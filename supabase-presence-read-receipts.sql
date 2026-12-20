-- Sakina Study Space: presence, typing and message read receipts.
-- Safe additive migration. Does not reset account links or existing messages.
begin;

alter table public.shared_messages
  add column if not exists read_at timestamptz;

grant select, insert, delete, update (read_at)
on public.shared_messages to authenticated;

drop policy if exists shared_messages_mark_read on public.shared_messages;
create policy shared_messages_mark_read
on public.shared_messages
for update to authenticated
using (
  sender_id <> (select auth.uid())
  and exists (
    select 1 from public.study_links l
    where l.student_id = shared_messages.student_id
      and l.supporter_id = shared_messages.supporter_id
      and l.status = 'approved'
      and ((select auth.uid()) = l.student_id or (select auth.uid()) = l.supporter_id)
  )
)
with check (
  sender_id <> (select auth.uid())
  and exists (
    select 1 from public.study_links l
    where l.student_id = shared_messages.student_id
      and l.supporter_id = shared_messages.supporter_id
      and l.status = 'approved'
      and ((select auth.uid()) = l.student_id or (select auth.uid()) = l.supporter_id)
  )
);

create table if not exists public.shared_presence (
  user_id uuid primary key references auth.users(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  supporter_id uuid not null references auth.users(id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  is_typing boolean not null default false,
  updated_at timestamptz not null default now(),
  check (student_id <> supporter_id),
  check (user_id = student_id or user_id = supporter_id)
);

create index if not exists shared_presence_pair_idx
on public.shared_presence(student_id, supporter_id, last_seen_at desc);

alter table public.shared_presence enable row level security;
revoke all on public.shared_presence from anon, authenticated;
grant select, insert, update on public.shared_presence to authenticated;

drop policy if exists shared_presence_read_linked on public.shared_presence;
create policy shared_presence_read_linked
on public.shared_presence for select to authenticated
using (
  exists (
    select 1 from public.study_links l
    where l.student_id = shared_presence.student_id
      and l.supporter_id = shared_presence.supporter_id
      and l.status = 'approved'
      and ((select auth.uid()) = l.student_id or (select auth.uid()) = l.supporter_id)
  )
);

drop policy if exists shared_presence_insert_self on public.shared_presence;
create policy shared_presence_insert_self
on public.shared_presence for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.study_links l
    where l.student_id = shared_presence.student_id
      and l.supporter_id = shared_presence.supporter_id
      and l.status = 'approved'
      and ((select auth.uid()) = l.student_id or (select auth.uid()) = l.supporter_id)
  )
);

drop policy if exists shared_presence_update_self on public.shared_presence;
create policy shared_presence_update_self
on public.shared_presence for update to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.study_links l
    where l.student_id = shared_presence.student_id
      and l.supporter_id = shared_presence.supporter_id
      and l.status = 'approved'
      and ((select auth.uid()) = l.student_id or (select auth.uid()) = l.supporter_id)
  )
)
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.study_links l
    where l.student_id = shared_presence.student_id
      and l.supporter_id = shared_presence.supporter_id
      and l.status = 'approved'
      and ((select auth.uid()) = l.student_id or (select auth.uid()) = l.supporter_id)
  )
);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'shared_messages'
    ) then
      alter publication supabase_realtime add table public.shared_messages;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'shared_presence'
    ) then
      alter publication supabase_realtime add table public.shared_presence;
    end if;
  end if;
end $$;

commit;
