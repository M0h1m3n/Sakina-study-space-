-- Shared private space for two separate accounts.
-- Run once in Supabase SQL Editor after reviewing the account-linking screen in the site.
-- A student explicitly links the supporter once; messages and shared journal then sync automatically.

drop function if exists public.ensure_sakina_auto_link();

-- Revoke any previously automatic link so the student explicitly reconnects once.
update public.study_links set status='pending' where status='approved';

create table if not exists public.shared_messages (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  supporter_id uuid not null references auth.users(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now(),
  check (student_id <> supporter_id)
);

create table if not exists public.shared_journal_entries (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  supporter_id uuid not null references auth.users(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (student_id <> supporter_id)
);

create table if not exists public.shared_memories (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references auth.users(id) on delete cascade,
  supporter_id uuid not null references auth.users(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  body text not null default '' check (char_length(body) <= 5000),
  created_at timestamptz not null default now(),
  check (student_id <> supporter_id)
);

create index if not exists shared_messages_pair_time_idx on public.shared_messages(student_id,supporter_id,created_at);
create index if not exists shared_journal_pair_time_idx on public.shared_journal_entries(student_id,supporter_id,created_at desc);
create index if not exists shared_memories_pair_time_idx on public.shared_memories(student_id,supporter_id,created_at desc);

alter table public.shared_messages enable row level security;
alter table public.shared_journal_entries enable row level security;
alter table public.shared_memories enable row level security;

revoke all on public.shared_messages, public.shared_journal_entries, public.shared_memories from anon, authenticated;
grant select, insert, delete on public.shared_messages to authenticated;
grant select, insert, update, delete on public.shared_journal_entries to authenticated;
grant select, insert, delete on public.shared_memories to authenticated;

drop policy if exists shared_messages_read_linked on public.shared_messages;
drop policy if exists shared_messages_insert_linked on public.shared_messages;
drop policy if exists shared_messages_delete_own on public.shared_messages;
create policy shared_messages_read_linked on public.shared_messages for select to authenticated using (
  sender_id = (select auth.uid()) or exists (
    select 1 from public.study_links l
    where l.student_id=shared_messages.student_id and l.supporter_id=shared_messages.supporter_id and l.status='approved'
      and ((select auth.uid())=l.student_id or (select auth.uid())=l.supporter_id)
  )
);
create policy shared_messages_insert_linked on public.shared_messages for insert to authenticated with check (
  sender_id=(select auth.uid()) and exists (
    select 1 from public.study_links l
    where l.student_id=shared_messages.student_id and l.supporter_id=shared_messages.supporter_id and l.status='approved'
      and ((select auth.uid())=l.student_id or (select auth.uid())=l.supporter_id)
  )
);
create policy shared_messages_delete_own on public.shared_messages for delete to authenticated using (sender_id=(select auth.uid()));

drop policy if exists shared_journal_read_linked on public.shared_journal_entries;
drop policy if exists shared_journal_insert_linked on public.shared_journal_entries;
drop policy if exists shared_journal_update_own on public.shared_journal_entries;
drop policy if exists shared_journal_delete_own on public.shared_journal_entries;
create policy shared_journal_read_linked on public.shared_journal_entries for select to authenticated using (
  exists (select 1 from public.study_links l where l.student_id=shared_journal_entries.student_id and l.supporter_id=shared_journal_entries.supporter_id and l.status='approved'
    and ((select auth.uid())=l.student_id or (select auth.uid())=l.supporter_id))
);
create policy shared_journal_insert_linked on public.shared_journal_entries for insert to authenticated with check (
  author_id=(select auth.uid()) and exists (select 1 from public.study_links l where l.student_id=shared_journal_entries.student_id and l.supporter_id=shared_journal_entries.supporter_id and l.status='approved'
    and ((select auth.uid())=l.student_id or (select auth.uid())=l.supporter_id))
);
create policy shared_journal_update_own on public.shared_journal_entries for update to authenticated using (author_id=(select auth.uid())) with check (author_id=(select auth.uid()));
create policy shared_journal_delete_own on public.shared_journal_entries for delete to authenticated using (author_id=(select auth.uid()));

drop policy if exists shared_memories_read_linked on public.shared_memories;
drop policy if exists shared_memories_insert_linked on public.shared_memories;
drop policy if exists shared_memories_delete_own on public.shared_memories;
create policy shared_memories_read_linked on public.shared_memories for select to authenticated using (
  exists (select 1 from public.study_links l where l.student_id=shared_memories.student_id and l.supporter_id=shared_memories.supporter_id and l.status='approved'
    and ((select auth.uid())=l.student_id or (select auth.uid())=l.supporter_id))
);
create policy shared_memories_insert_linked on public.shared_memories for insert to authenticated with check (
  author_id=(select auth.uid()) and exists (select 1 from public.study_links l where l.student_id=shared_memories.student_id and l.supporter_id=shared_memories.supporter_id and l.status='approved'
    and ((select auth.uid())=l.student_id or (select auth.uid())=l.supporter_id))
);
create policy shared_memories_delete_own on public.shared_memories for delete to authenticated using (author_id=(select auth.uid()));

create or replace function public.link_shared_space(p_supporter_email text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student uuid := auth.uid();
  v_supporter uuid;
  v_role text;
begin
  if v_student is null then raise exception 'You must be signed in'; end if;
  select coalesce(u.raw_user_meta_data->>'study_role','') into v_role from auth.users u where u.id=v_student;
  if v_role <> 'student' then raise exception 'Only the student account can approve the shared space'; end if;
  if lower(coalesce((select u.email from auth.users u where u.id=v_student),'')) = lower(trim(p_supporter_email)) then
    raise exception 'You cannot link your account to itself';
  end if;
  select u.id into v_supporter from auth.users u where lower(u.email)=lower(trim(p_supporter_email)) and u.raw_user_meta_data->>'study_role'='supporter' limit 1;
  if v_supporter is null then raise exception 'No account found for that email. The supporter must create an account first.'; end if;
  insert into public.study_links(student_id,supporter_id,status)
  values(v_student,v_supporter,'approved')
  on conflict(student_id,supporter_id) do update set status='approved';
  return true;
end;
$$;
revoke all on function public.link_shared_space(text) from public, anon;
grant execute on function public.link_shared_space(text) to authenticated;
