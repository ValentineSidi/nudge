-- Initial schema for Nudge on AWS Amplify Gen 3.
-- Before launching for students, update the placeholder domain in public.app_settings
-- and the placeholder office emails in public.offices using a new migration file
-- (never edit this file after it has been applied to an environment).

create table public.app_settings (
  key        text primary key,
  value      text not null,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (key, value)
values ('allowed_email_domain', 'YOUR_DOMAIN');

alter table public.app_settings enable row level security;

create policy "app_settings_select_domain" on public.app_settings for select
  to authenticated using (key = 'allowed_email_domain');

grant select on public.app_settings to authenticated;

-- University offices directory (placeholder emails, replace later in a new migration).
create table public.offices (
  slug        text primary key,
  name        text not null,
  email       text not null,
  description text not null,
  sort_order  integer not null default 0
);

insert into public.offices (slug, name, email, description, sort_order) values
  ('registrar', 'Registrar and Records', 'REPLACE_WITH_REGISTRAR_EMAIL', 'Registration, transcripts, student status letters, and graduation records.', 1),
  ('examinations', 'Examinations Office', 'REPLACE_WITH_EXAMS_EMAIL', 'Missing marks, exam timetables, retakes, and result inquiries.', 2),
  ('finance', 'Student Finance', 'REPLACE_WITH_FINANCE_EMAIL', 'Tuition statements, fee clearance, receipts, and funding inquiries.', 3),
  ('it-support', 'IT and Portal Support', 'REPLACE_WITH_IT_EMAIL', 'LMS access, student portal logins, email accounts, and technical issues.', 4),
  ('library', 'Library Services', 'REPLACE_WITH_LIBRARY_EMAIL', 'Digital library access, reading lists, and borrowing questions.', 5),
  ('student-affairs', 'Student Affairs', 'REPLACE_WITH_STUDENT_AFFAIRS_EMAIL', 'Welfare, accommodation advice, accessibility, and general student support.', 6);

alter table public.offices enable row level security;

create policy "offices_select_authenticated" on public.offices for select
  to authenticated using (true);

grant select on public.offices to authenticated;

-- Standardized issue topics used for anonymous class rep grouping.
create table public.issue_topics (
  key         text primary key,
  office_slug text not null references public.offices (slug) on delete restrict,
  category    text not null,
  label       text not null,
  sort_order  integer not null default 0
);

create index issue_topics_office_slug_idx on public.issue_topics (office_slug);

insert into public.issue_topics (key, office_slug, category, label, sort_order) values
  ('missing-marks', 'examinations', 'Marks', 'Missing exam or CAT marks', 1),
  ('exam-timetable', 'examinations', 'Timetable', 'Exam timetable clash or missing unit', 2),
  ('retake-appeal', 'examinations', 'Results', 'Remarking or retake update delayed', 3),
  ('course-registration', 'registrar', 'Registration', 'Unit registration blocked or pending', 4),
  ('transcript-request', 'registrar', 'Documents', 'Transcript or status letter delayed', 5),
  ('graduation-list', 'registrar', 'Graduation', 'Graduation clearance or name correction', 6),
  ('fee-statement', 'finance', 'Fees', 'Payment not reflected on fee statement', 7),
  ('fee-clearance', 'finance', 'Clearance', 'Fee clearance or refund pending', 8),
  ('funding-inquiry', 'finance', 'Funding', 'Scholarship or loan update delayed', 9),
  ('lms-access', 'it-support', 'Portal', 'Missing units or login issue on LMS', 10),
  ('student-email', 'it-support', 'Account', 'University email account issue', 11),
  ('portal-error', 'it-support', 'Portal', 'Student portal error or outage', 12),
  ('library-access', 'library', 'Access', 'E-library or journal login issue', 13),
  ('library-material', 'library', 'Resources', 'Missing course reading material', 14),
  ('welfare-support', 'student-affairs', 'Support', 'Student welfare or advising follow-up', 15),
  ('accessibility-request', 'student-affairs', 'Support', 'Accessibility or special arrangement request', 16),
  ('other-issue', 'student-affairs', 'Other', 'Other unanswered issue', 17);

alter table public.issue_topics enable row level security;

create policy "issue_topics_select_authenticated" on public.issue_topics for select
  to authenticated using (true);

grant select on public.issue_topics to authenticated;

-- Student profile storing their chosen username. Created once after sign-up.
create table public.profiles (
  id         text primary key default auth.uid() references auth."user" (id) on delete cascade,
  username   text not null,
  created_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9][a-z0-9_-]{2,23}$')
);

create unique index profiles_username_lower_uidx on public.profiles (lower(username));

alter table public.profiles enable row level security;

create policy "profiles_select_own" on public.profiles for select
  to authenticated using ((select auth.uid()) = id);

create policy "profiles_insert_own" on public.profiles for insert
  to authenticated with check (
    (select auth.uid()) = id
    and coalesce(((select auth.jwt())->>'email_verified')::boolean, false)
    and split_part(lower(coalesce((select auth.jwt())->>'email', '')), '@', 2) =
      (select lower(value) from public.app_settings where key = 'allowed_email_domain')
  );

create policy "profiles_update_own" on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check (
    (select auth.uid()) = id
    and coalesce(((select auth.jwt())->>'email_verified')::boolean, false)
    and split_part(lower(coalesce((select auth.jwt())->>'email', '')), '@', 2) =
      (select lower(value) from public.app_settings where key = 'allowed_email_domain')
  );

create policy "profiles_delete_own" on public.profiles for delete
  to authenticated using ((select auth.uid()) = id);

grant select, insert, update, delete on public.profiles to authenticated;

-- Class reps table controlling access to anonymous aggregate counts.
-- Only an administrator running SQL (aws amplifygen3 db query) adds or removes rows.
create table public.class_reps (
  user_id    text primary key references auth."user" (id) on delete cascade,
  note       text,
  created_at timestamptz not null default now()
);

alter table public.class_reps enable row level security;

create policy "class_reps_select_self" on public.class_reps for select
  to authenticated using ((select auth.uid()) = user_id);

grant select on public.class_reps to authenticated;

-- Student issue reports. Strictly owner-only via row level security.
create table public.issues (
  id          bigint generated always as identity primary key,
  owner_id    text not null default auth.uid() references auth."user" (id) on delete cascade,
  office_slug text not null references public.offices (slug) on delete restrict,
  topic_key   text not null references public.issue_topics (key) on delete restrict,
  title       text not null check (char_length(trim(title)) between 3 and 120),
  details     text not null check (char_length(trim(details)) between 10 and 2000),
  status      text not null default 'open' check (status in ('open', 'sent', 'replied', 'solved')),
  created_at  timestamptz not null default now(),
  sent_at     timestamptz,
  replied_at  timestamptz,
  solved_at   timestamptz,
  updated_at  timestamptz not null default now()
);

create index issues_owner_id_idx on public.issues (owner_id);
create index issues_office_topic_idx on public.issues (office_slug, topic_key);
create index issues_status_idx on public.issues (status);
create index issues_topic_key_idx on public.issues (topic_key);

alter table public.issues enable row level security;

create policy "issues_select_own" on public.issues for select
  to authenticated using ((select auth.uid()) = owner_id);

create policy "issues_insert_own" on public.issues for insert
  to authenticated with check (
    (select auth.uid()) = owner_id
    and coalesce(((select auth.jwt())->>'email_verified')::boolean, false)
    and split_part(lower(coalesce((select auth.jwt())->>'email', '')), '@', 2) =
      (select lower(value) from public.app_settings where key = 'allowed_email_domain')
  );

create policy "issues_update_own" on public.issues for update
  to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and coalesce(((select auth.jwt())->>'email_verified')::boolean, false)
    and split_part(lower(coalesce((select auth.jwt())->>'email', '')), '@', 2) =
      (select lower(value) from public.app_settings where key = 'allowed_email_domain')
  );

create policy "issues_delete_own" on public.issues for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.issues to authenticated;

-- Anonymous class rep summary RPC.
-- Returns ONLY aggregated counts when 3 or more distinct students report the same office + topic.
-- Never returns student ids, emails, usernames, issue titles, or free-text details.
create function public.class_rep_issue_counts()
returns table (
  office_slug      text,
  office_name      text,
  topic_key        text,
  topic_label      text,
  category         text,
  student_count    bigint,
  active_count     bigint,
  replied_count    bigint,
  solved_count     bigint,
  avg_days_waiting integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.class_reps cr
    where cr.user_id = (select auth.uid())
  ) then
    raise exception 'Class rep access required' using errcode = '42501';
  end if;

  return query
  select
    o.slug as office_slug,
    o.name as office_name,
    t.key as topic_key,
    t.label as topic_label,
    t.category as category,
    count(distinct i.owner_id) as student_count,
    count(distinct i.owner_id) filter (where i.status in ('open', 'sent')) as active_count,
    count(distinct i.owner_id) filter (where i.status = 'replied') as replied_count,
    count(distinct i.owner_id) filter (where i.status = 'solved') as solved_count,
    coalesce(
      round(
        avg(
          greatest(
            0,
            extract(
              epoch from (
                coalesce(i.solved_at, now()) - coalesce(i.sent_at, i.created_at)
              )
            ) / 86400.0
          )
        )
      )::integer,
      0
    ) as avg_days_waiting
  from public.issues i
  join public.offices o on o.slug = i.office_slug
  join public.issue_topics t on t.key = i.topic_key
  group by o.slug, o.name, t.key, t.label, t.category
  having count(distinct i.owner_id) >= 3
  order by count(distinct i.owner_id) desc, avg_days_waiting desc, o.name asc, t.label asc;
end;
$$;

revoke execute on function public.class_rep_issue_counts() from public, anon;
grant execute on function public.class_rep_issue_counts() to authenticated;
