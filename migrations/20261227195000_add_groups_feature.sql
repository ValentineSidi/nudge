-- Groups feature and longest-wait metric for class reps.
-- Leaves 20261227191200_create_nudge_schema.sql untouched.

create schema if not exists private;

-- Update class rep issue summary to include max_days_waiting (longest wait).
drop function if exists public.class_rep_issue_counts();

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
  avg_days_waiting integer,
  max_days_waiting integer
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
    ) as avg_days_waiting,
    coalesce(
      floor(
        max(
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
    ) as max_days_waiting
  from public.issues i
  join public.offices o on o.slug = i.office_slug
  join public.issue_topics t on t.key = i.topic_key
  group by o.slug, o.name, t.key, t.label, t.category
  having count(distinct i.owner_id) >= 3
  order by count(distinct i.owner_id) desc, max_days_waiting desc, o.name asc, t.label asc;
end;
$$;

revoke execute on function public.class_rep_issue_counts() from public, anon;
grant execute on function public.class_rep_issue_counts() to authenticated;

-- ---------------------------------------------------------------------------
-- Helper functions (private schema, never exposed via Data API)
-- ---------------------------------------------------------------------------

create function private.normalize_admission(raw text)
returns text
language sql
immutable
set search_path = ''
as $$
  select upper(regexp_replace(trim(coalesce(raw, '')), '\s+', '', 'g'));
$$;

create function private.is_class_rep()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.class_reps cr
    where cr.user_id = (select auth.uid())
  );
$$;

create function private.is_verified_student()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select auth.uid()) is not null
    and coalesce(((select auth.jwt())->>'email_verified')::boolean, false)
    and split_part(lower(coalesce((select auth.jwt())->>'email', '')), '@', 2) =
      (select lower(value) from public.app_settings where key = 'allowed_email_domain');
$$;

-- ---------------------------------------------------------------------------
-- Member saved identity (full name and admission number entered once)
-- ---------------------------------------------------------------------------

create table public.member_identities (
  user_id               text primary key default auth.uid() references auth."user" (id) on delete cascade,
  full_name             text not null check (char_length(trim(full_name)) between 2 and 120),
  admission_number      text not null check (char_length(trim(admission_number)) between 2 and 60),
  admission_number_norm text not null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index member_identities_adm_norm_idx on public.member_identities (admission_number_norm);

alter table public.member_identities enable row level security;

create policy "member_identities_select_own_or_rep" on public.member_identities for select
  to authenticated using ((select auth.uid()) = user_id or (select private.is_class_rep()));

create policy "member_identities_insert_own" on public.member_identities for insert
  to authenticated with check ((select auth.uid()) = user_id and (select private.is_verified_student()));

create policy "member_identities_update_own" on public.member_identities for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and (select private.is_verified_student()));

create policy "member_identities_delete_own" on public.member_identities for delete
  to authenticated using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.member_identities to authenticated;

-- ---------------------------------------------------------------------------
-- Group activities and groups
-- ---------------------------------------------------------------------------

create table public.group_activities (
  id                      bigint generated always as identity primary key,
  title                   text not null check (char_length(trim(title)) between 2 and 120),
  join_code               text not null unique,
  group_count             integer not null check (group_count between 1 and 100),
  max_group_size          integer not null check (max_group_size between 1 and 50),
  deadline                timestamptz not null,
  placements_confirmed_at timestamptz,
  created_by              text references auth."user" (id) on delete set null,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create index group_activities_created_by_idx on public.group_activities (created_by);

create table public.activity_groups (
  id           bigint generated always as identity primary key,
  activity_id  bigint not null references public.group_activities (id) on delete cascade,
  group_number integer not null check (group_number >= 1),
  name         text not null check (char_length(trim(name)) between 1 and 80),
  created_at   timestamptz not null default now(),
  unique (activity_id, group_number)
);

create index activity_groups_activity_id_idx on public.activity_groups (activity_id);

-- Class roster holding admission numbers. Direct access is REP ONLY.
create table public.activity_roster (
  id                    bigint generated always as identity primary key,
  activity_id           bigint not null references public.group_activities (id) on delete cascade,
  user_id               text references auth."user" (id) on delete set null,
  full_name             text not null check (char_length(trim(full_name)) between 2 and 120),
  admission_number      text not null check (char_length(trim(admission_number)) between 2 and 60),
  admission_number_norm text not null,
  group_id              bigint references public.activity_groups (id) on delete set null,
  source                text not null default 'self' check (source in ('self', 'preformed', 'rep')),
  joined_at             timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (activity_id, admission_number_norm)
);

create index activity_roster_activity_id_idx on public.activity_roster (activity_id);
create index activity_roster_group_id_idx on public.activity_roster (group_id);
create index activity_roster_user_id_idx on public.activity_roster (user_id);
create unique index activity_roster_activity_user_uidx on public.activity_roster (activity_id, user_id) where user_id is not null;

-- Helper listing activities the signed-in member belongs to (prevents RLS recursion).
create function private.my_activity_ids()
returns setof bigint
language sql
stable
security definer
set search_path = ''
as $$
  select r.activity_id
  from public.activity_roster r
  where r.user_id = (select auth.uid());
$$;

grant usage on schema private to authenticated;
grant execute on function private.normalize_admission(text) to authenticated;
grant execute on function private.is_class_rep() to authenticated;
grant execute on function private.is_verified_student() to authenticated;
grant execute on function private.my_activity_ids() to authenticated;

-- RLS for group_activities
alter table public.group_activities enable row level security;

create policy "group_activities_select_rep_or_member" on public.group_activities for select
  to authenticated using (
    (select private.is_class_rep())
    or id in (select private.my_activity_ids())
  );

create policy "group_activities_insert_rep" on public.group_activities for insert
  to authenticated with check ((select private.is_class_rep()));

create policy "group_activities_update_rep" on public.group_activities for update
  to authenticated
  using ((select private.is_class_rep()))
  with check ((select private.is_class_rep()));

create policy "group_activities_delete_rep" on public.group_activities for delete
  to authenticated using ((select private.is_class_rep()));

grant select, insert, update, delete on public.group_activities to authenticated;

-- RLS for activity_groups
alter table public.activity_groups enable row level security;

create policy "activity_groups_select_rep_or_member" on public.activity_groups for select
  to authenticated using (
    (select private.is_class_rep())
    or activity_id in (select private.my_activity_ids())
  );

create policy "activity_groups_insert_rep" on public.activity_groups for insert
  to authenticated with check ((select private.is_class_rep()));

create policy "activity_groups_update_rep" on public.activity_groups for update
  to authenticated
  using ((select private.is_class_rep()))
  with check ((select private.is_class_rep()));

create policy "activity_groups_delete_rep" on public.activity_groups for delete
  to authenticated using ((select private.is_class_rep()));

grant select, insert, update, delete on public.activity_groups to authenticated;

-- RLS for activity_roster: STRICTLY CLASS REPS ONLY.
-- Regular members never read this table directly, so they cannot access admission numbers.
alter table public.activity_roster enable row level security;

create policy "activity_roster_select_rep" on public.activity_roster for select
  to authenticated using ((select private.is_class_rep()));

create policy "activity_roster_insert_rep" on public.activity_roster for insert
  to authenticated with check ((select private.is_class_rep()));

create policy "activity_roster_update_rep" on public.activity_roster for update
  to authenticated
  using ((select private.is_class_rep()))
  with check ((select private.is_class_rep()));

create policy "activity_roster_delete_rep" on public.activity_roster for delete
  to authenticated using ((select private.is_class_rep()));

grant select, insert, update, delete on public.activity_roster to authenticated;

-- ---------------------------------------------------------------------------
-- Join code generator
-- ---------------------------------------------------------------------------

create function private.generate_join_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_i integer;
  v_attempts integer := 0;
begin
  loop
    v_attempts := v_attempts + 1;
    v_code := '';
    for v_i in 1..6 loop
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::integer, 1);
    end loop;
    exit when not exists (select 1 from public.group_activities a where a.join_code = v_code);
    if v_attempts > 40 then
      raise exception 'Could not generate a unique join code' using errcode = '23505';
    end if;
  end loop;
  return v_code;
end;
$$;

-- ---------------------------------------------------------------------------
-- Member RPCs (NEVER return other students' admission numbers)
-- ---------------------------------------------------------------------------

create function public.get_my_member_identity()
returns table (
  full_name        text,
  admission_number text
)
language sql
stable
security definer
set search_path = ''
as $$
  select mi.full_name, mi.admission_number
  from public.member_identities mi
  where mi.user_id = (select auth.uid());
$$;

revoke execute on function public.get_my_member_identity() from public, anon;
grant execute on function public.get_my_member_identity() to authenticated;

create function public.get_my_group_activities()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', a.id,
        'title', a.title,
        'joinCode', a.join_code,
        'groupCount', a.group_count,
        'maxGroupSize', a.max_group_size,
        'deadline', a.deadline,
        'isLocked', now() >= a.deadline,
        'myGroupId', my_row.group_id,
        'myFullName', my_row.full_name,
        'groups', (
          select coalesce(
            jsonb_agg(
              jsonb_build_object(
                'id', g.id,
                'groupNumber', g.group_number,
                'name', g.name,
                'memberCount', (
                  select count(*)::integer
                  from public.activity_roster cnt
                  where cnt.group_id = g.id
                )
              )
              order by g.group_number asc
            ),
            '[]'::jsonb
          )
          from public.activity_groups g
          where g.activity_id = a.id
        ),
        'teammates', (
          case
            when my_row.group_id is null then '[]'::jsonb
            else (
              select coalesce(
                jsonb_agg(
                  jsonb_build_object(
                    'fullName', tm.full_name,
                    'isYou', tm.user_id is not distinct from (select auth.uid())
                  )
                  order by tm.full_name asc
                ),
                '[]'::jsonb
              )
              from public.activity_roster tm
              where tm.group_id = my_row.group_id
            )
          end
        )
      )
      order by a.created_at desc
    ),
    '[]'::jsonb
  )
  from public.activity_roster my_row
  join public.group_activities a on a.id = my_row.activity_id
  where my_row.user_id = (select auth.uid());
$$;

revoke execute on function public.get_my_group_activities() from public, anon;
grant execute on function public.get_my_group_activities() to authenticated;

create function public.get_my_group_teammates(p_activity_id bigint)
returns table (
  full_name text,
  is_you    boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_group_id bigint;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select r.group_id
  into v_group_id
  from public.activity_roster r
  where r.activity_id = p_activity_id
    and r.user_id = (select auth.uid());

  if not found then
    raise exception 'You have not joined this activity' using errcode = '42501';
  end if;

  if v_group_id is null then
    return;
  end if;

  return query
  select
    tm.full_name,
    (tm.user_id is not distinct from (select auth.uid())) as is_you
  from public.activity_roster tm
  where tm.group_id = v_group_id
  order by tm.full_name asc;
end;
$$;

revoke execute on function public.get_my_group_teammates(bigint) from public, anon;
grant execute on function public.get_my_group_teammates(bigint) to authenticated;

create function public.join_group_activity(
  p_join_code        text,
  p_full_name        text,
  p_admission_number text
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      text := (select auth.uid());
  v_code     text := upper(trim(coalesce(p_join_code, '')));
  v_name     text := trim(coalesce(p_full_name, ''));
  v_adm      text := trim(coalesce(p_admission_number, ''));
  v_adm_norm text := private.normalize_admission(p_admission_number);
  v_activity public.group_activities%rowtype;
  v_existing public.activity_roster%rowtype;
begin
  if not (select private.is_verified_student()) then
    raise exception 'Verified university email required' using errcode = '42501';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'Enter your full name (2 to 120 characters).' using errcode = '22023';
  end if;

  if char_length(v_adm) < 2 or char_length(v_adm) > 60 or v_adm_norm = '' then
    raise exception 'Enter a valid admission number.' using errcode = '22023';
  end if;

  select * into v_activity
  from public.group_activities a
  where a.join_code = v_code;

  if not found then
    raise exception 'No activity matches that join code.' using errcode = 'P0002';
  end if;

  -- Save member identity once for future joins.
  insert into public.member_identities (user_id, full_name, admission_number, admission_number_norm, updated_at)
  values (v_uid, v_name, v_adm, v_adm_norm, now())
  on conflict (user_id) do update
    set full_name = excluded.full_name,
        admission_number = excluded.admission_number,
        admission_number_norm = excluded.admission_number_norm,
        updated_at = now();

  -- If this account already joined, return the activity id.
  if exists (
    select 1 from public.activity_roster r
    where r.activity_id = v_activity.id and r.user_id = v_uid
  ) then
    return v_activity.id;
  end if;

  -- If the admission number is already on the roster, link it if unclaimed, else reject.
  select * into v_existing
  from public.activity_roster r
  where r.activity_id = v_activity.id
    and r.admission_number_norm = v_adm_norm
  for update;

  if found then
    if v_existing.user_id is not null and v_existing.user_id <> v_uid then
      raise exception 'That admission number is already linked to another account in this activity.' using errcode = '23505';
    end if;

    update public.activity_roster
    set user_id = v_uid,
        full_name = v_name,
        admission_number = v_adm,
        updated_at = now()
    where id = v_existing.id;

    return v_activity.id;
  end if;

  insert into public.activity_roster (
    activity_id, user_id, full_name, admission_number, admission_number_norm, source
  )
  values (
    v_activity.id, v_uid, v_name, v_adm, v_adm_norm, 'self'
  );

  return v_activity.id;
end;
$$;

revoke execute on function public.join_group_activity(text, text, text) from public, anon;
grant execute on function public.join_group_activity(text, text, text) to authenticated;

create function public.pick_group(
  p_activity_id bigint,
  p_group_id    bigint
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      text := (select auth.uid());
  v_activity public.group_activities%rowtype;
  v_roster   public.activity_roster%rowtype;
  v_count    integer;
begin
  if not (select private.is_verified_student()) then
    raise exception 'Verified university email required' using errcode = '42501';
  end if;

  select * into v_activity
  from public.group_activities a
  where a.id = p_activity_id
  for update;

  if not found then
    raise exception 'Activity not found.' using errcode = 'P0002';
  end if;

  if now() >= v_activity.deadline then
    raise exception 'Choices are locked because the deadline has passed.' using errcode = '22023';
  end if;

  select * into v_roster
  from public.activity_roster r
  where r.activity_id = p_activity_id and r.user_id = v_uid
  for update;

  if not found then
    raise exception 'Join this activity with the class code first.' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.activity_groups g
    where g.id = p_group_id and g.activity_id = p_activity_id
  ) then
    raise exception 'That group does not belong to this activity.' using errcode = '22023';
  end if;

  if v_roster.group_id = p_group_id then
    return;
  end if;

  select count(*)::integer into v_count
  from public.activity_roster r
  where r.group_id = p_group_id;

  if v_count >= v_activity.max_group_size then
    raise exception 'That group is full. Pick another group with open space.' using errcode = '22023';
  end if;

  update public.activity_roster
  set group_id = p_group_id,
      updated_at = now()
  where id = v_roster.id;
end;
$$;

revoke execute on function public.pick_group(bigint, bigint) from public, anon;
grant execute on function public.pick_group(bigint, bigint) to authenticated;

create function public.submit_preformed_group(
  p_activity_id bigint,
  p_members     jsonb
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid           text := (select auth.uid());
  v_activity      public.group_activities%rowtype;
  v_member_count  integer;
  v_empty_group   bigint;
  v_item          jsonb;
  v_name          text;
  v_adm           text;
  v_adm_norm      text;
  v_seen          text[] := array[]::text[];
  v_my_roster     public.activity_roster%rowtype;
  v_existing      public.activity_roster%rowtype;
  v_found_self    boolean := false;
begin
  if not (select private.is_verified_student()) then
    raise exception 'Verified university email required' using errcode = '42501';
  end if;

  select * into v_activity
  from public.group_activities a
  where a.id = p_activity_id
  for update;

  if not found then
    raise exception 'Activity not found.' using errcode = 'P0002';
  end if;

  if now() >= v_activity.deadline then
    raise exception 'Choices are locked because the deadline has passed.' using errcode = '22023';
  end if;

  select * into v_my_roster
  from public.activity_roster r
  where r.activity_id = p_activity_id and r.user_id = v_uid;

  if not found then
    raise exception 'Join this activity with the class code first.' using errcode = '42501';
  end if;

  if jsonb_typeof(p_members) <> 'array' then
    raise exception 'Enter a list of group members.' using errcode = '22023';
  end if;

  v_member_count := jsonb_array_length(p_members);

  if v_member_count < 1 then
    raise exception 'Add at least one member.' using errcode = '22023';
  end if;

  if v_member_count > v_activity.max_group_size then
    raise exception 'Too many members. Maximum group size is %.', v_activity.max_group_size using errcode = '22023';
  end if;

  -- First empty group in this activity.
  select g.id into v_empty_group
  from public.activity_groups g
  where g.activity_id = p_activity_id
    and not exists (
      select 1 from public.activity_roster r where r.group_id = g.id
    )
  order by g.group_number asc
  limit 1;

  if v_empty_group is null then
    raise exception 'There are no empty groups left. Ask your class rep for help.' using errcode = '22023';
  end if;

  -- Validate every member before writing anything.
  for v_item in select value from jsonb_array_elements(p_members) loop
    v_name := trim(coalesce(v_item->>'fullName', ''));
    v_adm := trim(coalesce(v_item->>'admissionNumber', ''));
    v_adm_norm := private.normalize_admission(v_adm);

    if char_length(v_name) < 2 or char_length(v_name) > 120 then
      raise exception 'Every member needs a full name (2 to 120 characters).' using errcode = '22023';
    end if;

    if char_length(v_adm) < 2 or char_length(v_adm) > 60 or v_adm_norm = '' then
      raise exception 'Every member needs a valid admission number.' using errcode = '22023';
    end if;

    if v_adm_norm = any(v_seen) then
      raise exception 'Duplicate admission number in your form: %.', v_adm using errcode = '23505';
    end if;
    v_seen := array_append(v_seen, v_adm_norm);

    if v_adm_norm = v_my_roster.admission_number_norm then
      v_found_self := true;
    end if;

    select * into v_existing
    from public.activity_roster r
    where r.activity_id = p_activity_id
      and r.admission_number_norm = v_adm_norm;

    if found and v_existing.group_id is not null and v_existing.id <> v_my_roster.id then
      raise exception '% is already placed in another group.', v_existing.full_name using errcode = '23505';
    end if;
  end loop;

  if not v_found_self then
    raise exception 'Include your own admission number (%) in the group list.', v_my_roster.admission_number using errcode = '22023';
  end if;

  -- Place all members atomically into the first empty group.
  for v_item in select value from jsonb_array_elements(p_members) loop
    v_name := trim(v_item->>'fullName');
    v_adm := trim(v_item->>'admissionNumber');
    v_adm_norm := private.normalize_admission(v_adm);

    select * into v_existing
    from public.activity_roster r
    where r.activity_id = p_activity_id
      and r.admission_number_norm = v_adm_norm;

    if found then
      update public.activity_roster
      set group_id = v_empty_group,
          updated_at = now()
      where id = v_existing.id;
    else
      insert into public.activity_roster (
        activity_id, full_name, admission_number, admission_number_norm, group_id, source
      )
      values (
        p_activity_id, v_name, v_adm, v_adm_norm, v_empty_group, 'preformed'
      );
    end if;
  end loop;

  return v_empty_group;
end;
$$;

revoke execute on function public.submit_preformed_group(bigint, jsonb) from public, anon;
grant execute on function public.submit_preformed_group(bigint, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Class rep RPCs (any member of public.class_reps can manage activities)
-- ---------------------------------------------------------------------------

create function public.rep_list_activities()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (select private.is_class_rep()) then
    raise exception 'Class rep access required' using errcode = '42501';
  end if;

  return (
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', a.id,
          'title', a.title,
          'joinCode', a.join_code,
          'groupCount', a.group_count,
          'maxGroupSize', a.max_group_size,
          'deadline', a.deadline,
          'isLocked', now() >= a.deadline,
          'placementsConfirmedAt', a.placements_confirmed_at,
          'totalStudents', (select count(*)::integer from public.activity_roster r where r.activity_id = a.id),
          'placedStudents', (select count(*)::integer from public.activity_roster r where r.activity_id = a.id and r.group_id is not null),
          'unplacedStudents', (select count(*)::integer from public.activity_roster r where r.activity_id = a.id and r.group_id is null)
        )
        order by a.created_at desc
      ),
      '[]'::jsonb
    )
    from public.group_activities a
  );
end;
$$;

revoke execute on function public.rep_list_activities() from public, anon;
grant execute on function public.rep_list_activities() to authenticated;

create function public.rep_create_activity(
  p_title          text,
  p_group_count    integer,
  p_max_group_size integer,
  p_deadline       timestamptz
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text := trim(coalesce(p_title, ''));
  v_id    bigint;
  v_i     integer;
begin
  if not (select private.is_class_rep()) then
    raise exception 'Class rep access required' using errcode = '42501';
  end if;

  if char_length(v_title) < 2 or char_length(v_title) > 120 then
    raise exception 'Activity name must be 2 to 120 characters.' using errcode = '22023';
  end if;

  if p_group_count < 1 or p_group_count > 100 then
    raise exception 'Number of groups must be between 1 and 100.' using errcode = '22023';
  end if;

  if p_max_group_size < 1 or p_max_group_size > 50 then
    raise exception 'Maximum group size must be between 1 and 50.' using errcode = '22023';
  end if;

  insert into public.group_activities (title, join_code, group_count, max_group_size, deadline, created_by)
  values (v_title, private.generate_join_code(), p_group_count, p_max_group_size, p_deadline, (select auth.uid()))
  returning id into v_id;

  for v_i in 1..p_group_count loop
    insert into public.activity_groups (activity_id, group_number, name)
    values (v_id, v_i, 'Group ' || v_i::text);
  end loop;

  return v_id;
end;
$$;

revoke execute on function public.rep_create_activity(text, integer, integer, timestamptz) from public, anon;
grant execute on function public.rep_create_activity(text, integer, integer, timestamptz) to authenticated;

create function public.rep_update_activity(
  p_activity_id    bigint,
  p_title          text,
  p_group_count    integer,
  p_max_group_size integer,
  p_deadline       timestamptz
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title    text := trim(coalesce(p_title, ''));
  v_activity public.group_activities%rowtype;
  v_max_used integer;
  v_i        integer;
begin
  if not (select private.is_class_rep()) then
    raise exception 'Class rep access required' using errcode = '42501';
  end if;

  select * into v_activity
  from public.group_activities a
  where a.id = p_activity_id
  for update;

  if not found then
    raise exception 'Activity not found.' using errcode = 'P0002';
  end if;

  if char_length(v_title) < 2 or char_length(v_title) > 120 then
    raise exception 'Activity name must be 2 to 120 characters.' using errcode = '22023';
  end if;

  select coalesce(max(cnt), 0) into v_max_used
  from (
    select count(*)::integer as cnt
    from public.activity_roster r
    where r.activity_id = p_activity_id and r.group_id is not null
    group by r.group_id
  ) sub;

  if p_max_group_size < v_max_used then
    raise exception 'Maximum size cannot be below % because a group already has that many students.', v_max_used using errcode = '22023';
  end if;

  if p_group_count < v_activity.group_count then
    if exists (
      select 1
      from public.activity_groups g
      join public.activity_roster r on r.group_id = g.id
      where g.activity_id = p_activity_id and g.group_number > p_group_count
    ) then
      raise exception 'Move students out of groups above % before reducing the number of groups.', p_group_count using errcode = '22023';
    end if;

    delete from public.activity_groups
    where activity_id = p_activity_id and group_number > p_group_count;
  elsif p_group_count > v_activity.group_count then
    for v_i in (v_activity.group_count + 1)..p_group_count loop
      insert into public.activity_groups (activity_id, group_number, name)
      values (p_activity_id, v_i, 'Group ' || v_i::text);
    end loop;
  end if;

  update public.group_activities
  set title = v_title,
      group_count = p_group_count,
      max_group_size = p_max_group_size,
      deadline = p_deadline,
      updated_at = now()
  where id = p_activity_id;
end;
$$;

revoke execute on function public.rep_update_activity(bigint, text, integer, integer, timestamptz) from public, anon;
grant execute on function public.rep_update_activity(bigint, text, integer, integer, timestamptz) to authenticated;

create function public.rep_get_activity_detail(p_activity_id bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not (select private.is_class_rep()) then
    raise exception 'Class rep access required' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'id', a.id,
    'title', a.title,
    'joinCode', a.join_code,
    'groupCount', a.group_count,
    'maxGroupSize', a.max_group_size,
    'deadline', a.deadline,
    'isLocked', now() >= a.deadline,
    'placementsConfirmedAt', a.placements_confirmed_at,
    'groups', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', g.id,
            'groupNumber', g.group_number,
            'name', g.name
          )
          order by g.group_number asc
        ),
        '[]'::jsonb
      )
      from public.activity_groups g
      where g.activity_id = a.id
    ),
    'roster', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', r.id,
            'fullName', r.full_name,
            'admissionNumber', r.admission_number,
            'groupId', r.group_id,
            'source', r.source,
            'hasAccount', r.user_id is not null
          )
          order by r.full_name asc
        ),
        '[]'::jsonb
      )
      from public.activity_roster r
      where r.activity_id = a.id
    )
  ) into v_result
  from public.group_activities a
  where a.id = p_activity_id;

  if v_result is null then
    raise exception 'Activity not found.' using errcode = 'P0002';
  end if;

  return v_result;
end;
$$;

revoke execute on function public.rep_get_activity_detail(bigint) from public, anon;
grant execute on function public.rep_get_activity_detail(bigint) to authenticated;

create function public.rep_import_roster(
  p_activity_id bigint,
  p_entries     jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item     jsonb;
  v_name     text;
  v_adm      text;
  v_adm_norm text;
  v_added    integer := 0;
  v_skipped  integer := 0;
begin
  if not (select private.is_class_rep()) then
    raise exception 'Class rep access required' using errcode = '42501';
  end if;

  if not exists (select 1 from public.group_activities a where a.id = p_activity_id) then
    raise exception 'Activity not found.' using errcode = 'P0002';
  end if;

  if jsonb_typeof(p_entries) <> 'array' then
    raise exception 'Provide a list of students.' using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(p_entries) loop
    v_name := trim(coalesce(v_item->>'fullName', ''));
    v_adm := trim(coalesce(v_item->>'admissionNumber', ''));
    v_adm_norm := private.normalize_admission(v_adm);

    if char_length(v_name) < 2 or v_adm_norm = '' then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    insert into public.activity_roster (
      activity_id, full_name, admission_number, admission_number_norm, source
    )
    values (
      p_activity_id, v_name, v_adm, v_adm_norm, 'rep'
    )
    on conflict (activity_id, admission_number_norm) do nothing;

    if found then
      v_added := v_added + 1;
    else
      v_skipped := v_skipped + 1;
    end if;
  end loop;

  return jsonb_build_object('added', v_added, 'skipped', v_skipped);
end;
$$;

revoke execute on function public.rep_import_roster(bigint, jsonb) from public, anon;
grant execute on function public.rep_import_roster(bigint, jsonb) to authenticated;

create function public.rep_update_roster_entry(
  p_roster_id        bigint,
  p_full_name        text,
  p_admission_number text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row      public.activity_roster%rowtype;
  v_name     text := trim(coalesce(p_full_name, ''));
  v_adm      text := trim(coalesce(p_admission_number, ''));
  v_adm_norm text := private.normalize_admission(p_admission_number);
begin
  if not (select private.is_class_rep()) then
    raise exception 'Class rep access required' using errcode = '42501';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'Full name must be 2 to 120 characters.' using errcode = '22023';
  end if;

  if char_length(v_adm) < 2 or char_length(v_adm) > 60 or v_adm_norm = '' then
    raise exception 'Enter a valid admission number.' using errcode = '22023';
  end if;

  select * into v_row
  from public.activity_roster r
  where r.id = p_roster_id
  for update;

  if not found then
    raise exception 'Student entry not found.' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.activity_roster r
    where r.activity_id = v_row.activity_id
      and r.admission_number_norm = v_adm_norm
      and r.id <> p_roster_id
  ) then
    raise exception 'Another student in this activity already uses that admission number.' using errcode = '23505';
  end if;

  update public.activity_roster
  set full_name = v_name,
      admission_number = v_adm,
      admission_number_norm = v_adm_norm,
      updated_at = now()
  where id = p_roster_id;
end;
$$;

revoke execute on function public.rep_update_roster_entry(bigint, text, text) from public, anon;
grant execute on function public.rep_update_roster_entry(bigint, text, text) to authenticated;

create function public.rep_move_student(
  p_roster_id bigint,
  p_group_id  bigint
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row      public.activity_roster%rowtype;
  v_activity public.group_activities%rowtype;
  v_count    integer;
begin
  if not (select private.is_class_rep()) then
    raise exception 'Class rep access required' using errcode = '42501';
  end if;

  select * into v_row
  from public.activity_roster r
  where r.id = p_roster_id
  for update;

  if not found then
    raise exception 'Student entry not found.' using errcode = 'P0002';
  end if;

  select * into v_activity
  from public.group_activities a
  where a.id = v_row.activity_id
  for update;

  if p_group_id is not null then
    if not exists (
      select 1 from public.activity_groups g
      where g.id = p_group_id and g.activity_id = v_row.activity_id
    ) then
      raise exception 'That group does not belong to this activity.' using errcode = '22023';
    end if;

    if v_row.group_id is distinct from p_group_id then
      select count(*)::integer into v_count
      from public.activity_roster r
      where r.group_id = p_group_id;

      if v_count >= v_activity.max_group_size then
        raise exception 'That group is already full.' using errcode = '22023';
      end if;
    end if;
  end if;

  update public.activity_roster
  set group_id = p_group_id,
      updated_at = now()
  where id = p_roster_id;
end;
$$;

revoke execute on function public.rep_move_student(bigint, bigint) from public, anon;
grant execute on function public.rep_move_student(bigint, bigint) to authenticated;

create function public.rep_rename_group(
  p_group_id bigint,
  p_name     text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := trim(coalesce(p_name, ''));
begin
  if not (select private.is_class_rep()) then
    raise exception 'Class rep access required' using errcode = '42501';
  end if;

  if char_length(v_name) < 1 or char_length(v_name) > 80 then
    raise exception 'Group name must be 1 to 80 characters.' using errcode = '22023';
  end if;

  update public.activity_groups
  set name = v_name
  where id = p_group_id;
end;
$$;

revoke execute on function public.rep_rename_group(bigint, text) from public, anon;
grant execute on function public.rep_rename_group(bigint, text) to authenticated;

create function public.rep_remove_roster_entry(p_roster_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.is_class_rep()) then
    raise exception 'Class rep access required' using errcode = '42501';
  end if;

  delete from public.activity_roster where id = p_roster_id;
end;
$$;

revoke execute on function public.rep_remove_roster_entry(bigint) from public, anon;
grant execute on function public.rep_remove_roster_entry(bigint) to authenticated;

create function public.rep_confirm_placements(
  p_activity_id bigint,
  p_placements  jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_activity  public.group_activities%rowtype;
  v_item      jsonb;
  v_roster_id bigint;
  v_group_id  bigint;
  v_count     integer;
  v_applied   integer := 0;
begin
  if not (select private.is_class_rep()) then
    raise exception 'Class rep access required' using errcode = '42501';
  end if;

  select * into v_activity
  from public.group_activities a
  where a.id = p_activity_id
  for update;

  if not found then
    raise exception 'Activity not found.' using errcode = 'P0002';
  end if;

  if now() < v_activity.deadline then
    raise exception 'Wait until after the deadline before placing remaining students.' using errcode = '22023';
  end if;

  if jsonb_typeof(p_placements) <> 'array' then
    raise exception 'No placements provided.' using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(p_placements) loop
    v_roster_id := (v_item->>'rosterId')::bigint;
    v_group_id := (v_item->>'groupId')::bigint;

    if not exists (
      select 1 from public.activity_groups g
      where g.id = v_group_id and g.activity_id = p_activity_id
    ) then
      raise exception 'Invalid group in placement list.' using errcode = '22023';
    end if;

    select count(*)::integer into v_count
    from public.activity_roster r
    where r.group_id = v_group_id;

    if v_count >= v_activity.max_group_size then
      raise exception 'One of the selected groups would exceed the maximum size.' using errcode = '22023';
    end if;

    update public.activity_roster
    set group_id = v_group_id,
        updated_at = now()
    where id = v_roster_id
      and activity_id = p_activity_id
      and group_id is null;

    if found then
      v_applied := v_applied + 1;
    end if;
  end loop;

  update public.group_activities
  set placements_confirmed_at = now(),
      updated_at = now()
  where id = p_activity_id;

  return v_applied;
end;
$$;

revoke execute on function public.rep_confirm_placements(bigint, jsonb) from public, anon;
grant execute on function public.rep_confirm_placements(bigint, jsonb) to authenticated;
