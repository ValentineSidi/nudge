-- Collection forms, group activity board, participation notes and opt-in issue sharing.
-- Tables have no direct grants: all access goes through the functions below.

create table public.collections (
  id         bigint generated always as identity primary key,
  title      text not null check (char_length(trim(title)) between 3 and 80),
  units      text[] not null check (cardinality(units) between 1 and 40),
  closes_at  timestamptz not null,
  created_at timestamptz not null default now()
);

create table public.collection_entries (
  id               bigint generated always as identity primary key,
  collection_id    bigint not null references public.collections (id) on delete cascade,
  user_id          text not null,
  full_name        text not null check (char_length(trim(full_name)) between 2 and 80),
  admission_number text not null check (char_length(trim(admission_number)) between 2 and 60),
  unit             text not null,
  missing          text not null check (missing in ('CAT', 'Exam', 'Both')),
  unique (collection_id, user_id, unit)
);

create table public.activities_board (
  id         bigint generated always as identity primary key,
  title      text not null check (char_length(trim(title)) between 3 and 80),
  details    text not null check (char_length(trim(details)) between 3 and 1000),
  created_at timestamptz not null default now()
);

create table public.activity_responses (
  activity_id      bigint not null references public.activities_board (id) on delete cascade,
  user_id          text not null,
  full_name        text not null check (char_length(trim(full_name)) between 2 and 80),
  admission_number text not null check (char_length(trim(admission_number)) between 2 and 60),
  note             text not null default '' check (char_length(note) <= 500),
  placed           boolean not null default false,
  primary key (activity_id, user_id)
);

alter table public.collections enable row level security;
alter table public.collection_entries enable row level security;
alter table public.activities_board enable row level security;
alter table public.activity_responses enable row level security;
revoke all on public.collections, public.collection_entries,
  public.activities_board, public.activity_responses from anon, authenticated;

alter table public.issues add column shared_with_rep boolean not null default false;

create function public.rep_create_collection(p_title text, p_units text[], p_closes_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_rep();
  if p_closes_at <= now() then
    raise exception 'Choose a closing date in the future.';
  end if;
  insert into public.collections (title, units, closes_at) values (trim(p_title), p_units, p_closes_at);
end;
$$;

create function public.submit_collection_entry(
  p_collection_id bigint, p_full_name text, p_admission text, p_unit text, p_missing text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me text := private.require_member();
begin
  if not exists (select 1 from public.collections c
                 where c.id = p_collection_id and c.closes_at > now() and p_unit = any (c.units)) then
    raise exception 'This form is closed or the unit is not on it.';
  end if;
  insert into public.collection_entries (collection_id, user_id, full_name, admission_number, unit, missing)
  values (p_collection_id, me, trim(p_full_name), trim(p_admission), p_unit, p_missing)
  on conflict (collection_id, user_id, unit) do update
    set full_name = excluded.full_name, admission_number = excluded.admission_number, missing = excluded.missing;
end;
$$;

-- Reps see every entry. Students see only their own.
create function public.get_collections()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me text := private.require_member();
  am_rep boolean := exists (select 1 from public.class_reps r where r.user_id = me);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'title', c.title, 'units', c.units, 'closesAt', c.closes_at,
      'entries', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', e.id, 'fullName', e.full_name, 'admissionNumber', e.admission_number,
          'unit', e.unit, 'missing', e.missing) order by e.unit, e.full_name)
        from public.collection_entries e
        where e.collection_id = c.id and (am_rep or e.user_id = me)), '[]'::jsonb)
    ) order by c.created_at desc)
    from public.collections c), '[]'::jsonb);
end;
$$;

create function public.rep_delete_collection(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_rep();
  delete from public.collections where id = p_id;
end;
$$;

create function public.rep_create_activity(p_title text, p_details text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_rep();
  insert into public.activities_board (title, details) values (trim(p_title), trim(p_details));
end;
$$;

create function public.respond_to_activity(p_activity_id bigint, p_full_name text, p_admission text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me text := private.require_member();
begin
  insert into public.activity_responses (activity_id, user_id, full_name, admission_number, note)
  values (p_activity_id, me, trim(p_full_name), trim(p_admission), trim(coalesce(p_note, '')))
  on conflict (activity_id, user_id) do update
    set full_name = excluded.full_name, admission_number = excluded.admission_number, note = excluded.note;
end;
$$;

create function public.rep_place_response(p_activity_id bigint, p_key text, p_placed boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_rep();
  update public.activity_responses set placed = p_placed
  where activity_id = p_activity_id and user_id = p_key;
end;
$$;

-- Reps see every response. Students see only their own.
create function public.get_activities()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me text := private.require_member();
  am_rep boolean := exists (select 1 from public.class_reps r where r.user_id = me);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id, 'title', a.title, 'details', a.details,
      'responses', coalesce((
        select jsonb_agg(jsonb_build_object(
          'key', s.user_id, 'fullName', s.full_name, 'admissionNumber', s.admission_number,
          'note', s.note, 'placed', s.placed, 'isYou', s.user_id = me) order by s.full_name)
        from public.activity_responses s
        where s.activity_id = a.id and (am_rep or s.user_id = me)), '[]'::jsonb)
    ) order by a.created_at desc)
    from public.activities_board a), '[]'::jsonb);
end;
$$;

create function public.rep_delete_activity(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_rep();
  delete from public.activities_board where id = p_id;
end;
$$;

create function public.set_issue_shared(p_issue_id bigint, p_shared boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me text := private.require_member();
begin
  update public.issues set shared_with_rep = p_shared where id = p_issue_id and owner_id = me;
  if not found then
    raise exception 'Issue not found';
  end if;
end;
$$;

create function public.get_my_shared_issue_ids()
returns setof bigint language plpgsql stable security definer set search_path = '' as $$
declare
  me text := private.require_member();
begin
  return query select id from public.issues where owner_id = me and shared_with_rep;
end;
$$;

-- Only issues the student chose to share.
create function public.rep_get_shared_issues()
returns table (id bigint, username text, office_name text, title text, status text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_rep();
  return query
  select i.id, p.username::text, o.name::text, i.title::text, i.status::text
  from public.issues i
  join public.profiles p on p.id = i.owner_id
  join public.offices o on o.slug = i.office_slug
  where i.shared_with_rep
  order by i.id desc;
end;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'rep_create_collection(text,text[],timestamptz)', 'submit_collection_entry(bigint,text,text,text,text)',
    'get_collections()', 'rep_delete_collection(bigint)', 'rep_create_activity(text,text)',
    'respond_to_activity(bigint,text,text,text)', 'rep_place_response(bigint,text,boolean)',
    'get_activities()', 'rep_delete_activity(bigint)', 'set_issue_shared(bigint,boolean)',
    'get_my_shared_issue_ids()', 'rep_get_shared_issues()']
  loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
