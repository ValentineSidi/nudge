-- Class members and admins, rep-managed office emails, and shared solutions.
-- All access goes through the functions below. Earlier migrations are not edited.

create schema if not exists private;

create function private.require_member()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null
     or not coalesce(((select auth.jwt())->>'email_verified')::boolean, false)
     or split_part(lower(coalesce((select auth.jwt())->>'email', '')), '@', 2) is distinct from
        (select lower(value) from public.app_settings where key = 'allowed_email_domain')
  then
    raise exception 'Verified university account required' using errcode = '42501';
  end if;
  return (select auth.uid());
end;
$$;

create function private.require_rep()
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me text := private.require_member();
begin
  if not exists (select 1 from public.class_reps where user_id = me) then
    raise exception 'Class rep access required' using errcode = '42501';
  end if;
  return me;
end;
$$;

revoke execute on function private.require_member() from public, anon, authenticated;
revoke execute on function private.require_rep() from public, anon, authenticated;

-- Members list. Account ids are returned to reps only.
create function public.get_class_members()
returns table (member_id text, username text, is_rep boolean, is_you boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me text := private.require_member();
  am_rep boolean := exists (select 1 from public.class_reps c where c.user_id = me);
begin
  return query
  select case when am_rep then p.id end, p.username, r.user_id is not null, p.id = me
  from public.profiles p
  left join public.class_reps r on r.user_id = p.id
  order by (r.user_id is not null) desc, lower(p.username);
end;
$$;

create function public.rep_set_admin(p_member_id text, p_make_rep boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  lock table public.class_reps in exclusive mode;
  perform private.require_rep();
  if not exists (select 1 from public.profiles where id = p_member_id) then
    raise exception 'Member not found';
  end if;
  if p_make_rep then
    insert into public.class_reps (user_id) values (p_member_id) on conflict (user_id) do nothing;
  else
    if (select count(*) from public.class_reps) <= 1 then
      raise exception 'There must be at least one class rep';
    end if;
    delete from public.class_reps where user_id = p_member_id;
  end if;
end;
$$;

create function public.rep_save_office(p_slug text, p_name text, p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_rep();
  if char_length(trim(p_name)) not between 2 and 80 then
    raise exception 'Enter an office name';
  end if;
  if trim(p_email) !~ '^[^@\s,;?&]+@[^@\s,;?&]+\.[^@\s,;?&]+$' then
    raise exception 'Enter one valid email address';
  end if;
  update public.offices set name = trim(p_name), email = lower(trim(p_email)) where slug = p_slug;
  if not found then
    raise exception 'Office not found';
  end if;
end;
$$;

-- Solutions a student chooses to share. The name is hidden unless show_name is true.
create table public.shared_solutions (
  id         bigint generated always as identity primary key,
  issue_id   bigint not null unique references public.issues (id) on delete cascade,
  owner_id   text not null references auth."user" (id) on delete cascade,
  problem    text not null check (char_length(trim(problem)) between 3 and 160),
  solution   text not null check (char_length(trim(solution)) between 10 and 1000),
  show_name  boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.shared_solutions enable row level security;
-- No policies or grants: rows are reachable only through the functions below.

create function public.share_solution(p_issue_id bigint, p_problem text, p_solution text, p_show_name boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me text := private.require_member();
begin
  if not exists (
    select 1 from public.issues where id = p_issue_id and owner_id = me and status = 'solved'
  ) then
    raise exception 'You can only share your own solved issues' using errcode = '42501';
  end if;
  insert into public.shared_solutions (issue_id, owner_id, problem, solution, show_name)
  values (p_issue_id, me, trim(p_problem), trim(p_solution), coalesce(p_show_name, false))
  on conflict (issue_id) do update
    set problem = excluded.problem, solution = excluded.solution, show_name = excluded.show_name;
end;
$$;

create function public.get_shared_solutions()
returns table (id bigint, office_name text, topic_label text, problem text, solution text,
               shared_by text, can_remove boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me text := private.require_member();
  am_rep boolean := exists (select 1 from public.class_reps c where c.user_id = me);
begin
  return query
  select s.id, o.name, t.label, s.problem, s.solution,
         case when s.show_name then p.username end,
         s.owner_id = me or am_rep
  from public.shared_solutions s
  join public.issues i on i.id = s.issue_id
  join public.offices o on o.slug = i.office_slug
  join public.issue_topics t on t.key = i.topic_key
  left join public.profiles p on p.id = s.owner_id
  order by s.created_at desc;
end;
$$;

create function public.remove_shared_solution(p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me text := private.require_member();
begin
  delete from public.shared_solutions s
  where s.id = p_id
    and (s.owner_id = me or exists (select 1 from public.class_reps c where c.user_id = me));
  if not found then
    raise exception 'You cannot remove this post' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function
  public.get_class_members(), public.rep_set_admin(text, boolean), public.rep_save_office(text, text, text),
  public.share_solution(bigint, text, text, boolean), public.get_shared_solutions(),
  public.remove_shared_solution(bigint)
from public, anon;
grant execute on function
  public.get_class_members(), public.rep_set_admin(text, boolean), public.rep_save_office(text, text, text),
  public.share_solution(bigint, text, text, boolean), public.get_shared_solutions(),
  public.remove_shared_solution(bigint)
to authenticated;
