-- Add three shared-space features without changing existing tables or links.
-- Run this migration once in Supabase SQL Editor.

create table if not exists public.shared_study_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  supporter_id uuid not null references auth.users(id) on delete cascade,
  started_by uuid not null references auth.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  check (student_id <> supporter_id)
);

create unique index if not exists shared_study_one_active_session
on public.shared_study_sessions(student_id, supporter_id)
where ended_at is null;

create index if not exists shared_study_sessions_pair_time_idx
on public.shared_study_sessions(student_id, supporter_id, started_at desc);

create table if not exists public.shared_surprises (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  supporter_id uuid not null references auth.users(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  body text not null check (char_length(body) between 1 and 4000),
  unlock_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (student_id <> supporter_id)
);

create index if not exists shared_surprises_pair_unlock_idx
on public.shared_surprises(student_id, supporter_id, unlock_at);

create table if not exists public.shared_window_updates (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  supporter_id uuid not null references auth.users(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  mood text not null default '🌸',
  note text not null default '' check (char_length(note) <= 500),
  updated_at timestamptz not null default now(),
  unique(student_id, supporter_id, author_id),
  check (student_id <> supporter_id)
);

create index if not exists shared_window_pair_time_idx
on public.shared_window_updates(student_id, supporter_id, updated_at desc);

alter table public.shared_study_sessions enable row level security;
alter table public.shared_surprises enable row level security;
alter table public.shared_window_updates enable row level security;

revoke all on public.shared_study_sessions, public.shared_surprises, public.shared_window_updates from anon, authenticated;
grant select, insert on public.shared_study_sessions to authenticated;
grant update (ended_at) on public.shared_study_sessions to authenticated;
grant select, insert, delete on public.shared_surprises to authenticated;
grant select, insert on public.shared_window_updates to authenticated;
grant update (mood, note, updated_at) on public.shared_window_updates to authenticated;

drop policy if exists shared_sessions_read_linked on public.shared_study_sessions;
drop policy if exists shared_sessions_insert_self on public.shared_study_sessions;
drop policy if exists shared_sessions_end_self on public.shared_study_sessions;
create policy shared_sessions_read_linked on public.shared_study_sessions
for select to authenticated using (
  exists (select 1 from public.study_links l
    where l.student_id=shared_study_sessions.student_id
      and l.supporter_id=shared_study_sessions.supporter_id and l.status='approved'
      and ((select auth.uid())=l.student_id or (select auth.uid())=l.supporter_id))
);
create policy shared_sessions_insert_self on public.shared_study_sessions
for insert to authenticated with check (
  started_by=(select auth.uid()) and exists (
    select 1 from public.study_links l
    where l.student_id=shared_study_sessions.student_id
      and l.supporter_id=shared_study_sessions.supporter_id and l.status='approved'
      and ((select auth.uid())=l.student_id or (select auth.uid())=l.supporter_id))
);
create policy shared_sessions_end_self on public.shared_study_sessions
for update to authenticated using (
  started_by=(select auth.uid()) and exists (
    select 1 from public.study_links l where l.student_id=shared_study_sessions.student_id
      and l.supporter_id=shared_study_sessions.supporter_id and l.status='approved'
      and ((select auth.uid())=l.student_id or (select auth.uid())=l.supporter_id))
)
with check (
  started_by=(select auth.uid()) and exists (
    select 1 from public.study_links l where l.student_id=shared_study_sessions.student_id
      and l.supporter_id=shared_study_sessions.supporter_id and l.status='approved'
      and ((select auth.uid())=l.student_id or (select auth.uid())=l.supporter_id))
);

drop policy if exists shared_surprises_read_when_unlocked on public.shared_surprises;
drop policy if exists shared_surprises_insert_self on public.shared_surprises;
drop policy if exists shared_surprises_delete_self on public.shared_surprises;
create policy shared_surprises_read_when_unlocked on public.shared_surprises
for select to authenticated using (
  (author_id=(select auth.uid()) or unlock_at <= now()) and exists (
    select 1 from public.study_links l
    where l.student_id=shared_surprises.student_id
      and l.supporter_id=shared_surprises.supporter_id and l.status='approved'
      and ((select auth.uid())=l.student_id or (select auth.uid())=l.supporter_id))
);
create policy shared_surprises_insert_self on public.shared_surprises
for insert to authenticated with check (
  author_id=(select auth.uid()) and exists (
    select 1 from public.study_links l
    where l.student_id=shared_surprises.student_id
      and l.supporter_id=shared_surprises.supporter_id and l.status='approved'
      and ((select auth.uid())=l.student_id or (select auth.uid())=l.supporter_id))
);
create policy shared_surprises_delete_self on public.shared_surprises
for delete to authenticated using (author_id=(select auth.uid()));

drop policy if exists shared_window_read_linked on public.shared_window_updates;
drop policy if exists shared_window_insert_self on public.shared_window_updates;
drop policy if exists shared_window_update_self on public.shared_window_updates;
create policy shared_window_read_linked on public.shared_window_updates
for select to authenticated using (
  exists (select 1 from public.study_links l
    where l.student_id=shared_window_updates.student_id
      and l.supporter_id=shared_window_updates.supporter_id and l.status='approved'
      and ((select auth.uid())=l.student_id or (select auth.uid())=l.supporter_id))
);
create policy shared_window_insert_self on public.shared_window_updates
for insert to authenticated with check (
  author_id=(select auth.uid()) and exists (
    select 1 from public.study_links l
    where l.student_id=shared_window_updates.student_id
      and l.supporter_id=shared_window_updates.supporter_id and l.status='approved'
      and ((select auth.uid())=l.student_id or (select auth.uid())=l.supporter_id))
);
create policy shared_window_update_self on public.shared_window_updates
for update to authenticated using (
  author_id=(select auth.uid()) and exists (
    select 1 from public.study_links l where l.student_id=shared_window_updates.student_id
      and l.supporter_id=shared_window_updates.supporter_id and l.status='approved'
      and ((select auth.uid())=l.student_id or (select auth.uid())=l.supporter_id))
)
with check (
  author_id=(select auth.uid()) and exists (
    select 1 from public.study_links l where l.student_id=shared_window_updates.student_id
      and l.supporter_id=shared_window_updates.supporter_id and l.status='approved'
      and ((select auth.uid())=l.student_id or (select auth.uid())=l.supporter_id))
);
