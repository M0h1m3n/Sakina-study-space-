-- Sakina Study Space: restricted automatic sharing for the two intended accounts.
-- Run this migration in the Supabase SQL Editor for project hayhxysangawezjmbotd.

create table if not exists public.study_progress (
  student_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.study_links (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  supporter_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'approved' check (status in ('pending','approved','revoked')),
  created_at timestamptz not null default now(),
  unique (student_id, supporter_id),
  check (student_id <> supporter_id)
);

create index if not exists study_links_supporter_status_idx
  on public.study_links (supporter_id, status);
create index if not exists study_progress_updated_at_idx
  on public.study_progress (updated_at desc);

alter table public.study_progress enable row level security;
alter table public.study_progress force row level security;
alter table public.study_links enable row level security;
alter table public.study_links force row level security;

-- Remove any older policies first: permissive policies combine with OR.
do $$
declare p record;
begin
  for p in
    select policyname, tablename
    from pg_policies
    where schemaname = 'public'
      and tablename in ('study_progress','study_links')
  loop
    execute format('drop policy if exists %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

revoke all on public.study_progress from anon, authenticated;
revoke all on public.study_links from anon, authenticated;
grant select, insert, update, delete on public.study_progress to authenticated;
grant select on public.study_links to authenticated;

-- A student can read their own progress. Only the specifically linked supporter can read it too.
create policy study_progress_read_student_or_linked_supporter
on public.study_progress for select to authenticated
using (
  student_id = (select auth.uid())
  or exists (
    select 1 from public.study_links l
    where l.student_id = study_progress.student_id
      and l.supporter_id = (select auth.uid())
      and l.status = 'approved'
  )
);

-- Only the student account can create/change/delete their own progress payload.
create policy study_progress_write_student_only
on public.study_progress for all to authenticated
using (student_id = (select auth.uid()))
with check (student_id = (select auth.uid()));

-- Only the two participants can see the link row. Clients cannot create or edit links directly.
create policy study_links_read_participants
on public.study_links for select to authenticated
using (student_id = (select auth.uid()) or supporter_id = (select auth.uid()));

create or replace function public.ensure_sakina_auto_link()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_student uuid;
  v_supporter uuid;
begin
  if v_uid is null then
    raise exception 'You must be signed in';
  end if;

  select lower(u.email) into v_email
  from auth.users u
  where u.id = v_uid;

  if v_email not in ('sakinaalhshami7@gmail.com', 'hemo17414@gmail.com') then
    return false;
  end if;

  select u.id into v_student
  from auth.users u
  where lower(u.email) = 'sakinaalhshami7@gmail.com'
  limit 1;

  select u.id into v_supporter
  from auth.users u
  where lower(u.email) = 'hemo17414@gmail.com'
  limit 1;

  if v_student is null or v_supporter is null then
    return false;
  end if;

  insert into public.study_links (student_id, supporter_id, status)
  values (v_student, v_supporter, 'approved')
  on conflict (student_id, supporter_id)
  do update set status = 'approved';

  return true;
end;
$$;

revoke all on function public.ensure_sakina_auto_link() from public, anon;
grant execute on function public.ensure_sakina_auto_link() to authenticated;

-- Ensure no anonymous access to the underlying tables.
revoke all on public.study_progress, public.study_links from anon;
