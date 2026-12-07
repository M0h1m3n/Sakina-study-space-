-- Sakina Study Space: consent-based academic progress sharing
create table if not exists public.study_progress (
  student_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists public.study_shares (
  student_id uuid not null references auth.users(id) on delete cascade,
  supporter_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (student_id, supporter_id),
  check (student_id <> supporter_id)
);
create table if not exists public.study_invites (
  code text primary key,
  student_id uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  redeemed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.study_progress enable row level security;
alter table public.study_shares enable row level security;
alter table public.study_invites enable row level security;
drop policy if exists "student and approved supporters read progress" on public.study_progress;
create policy "student and approved supporters read progress" on public.study_progress
for select to authenticated using (
  student_id = (select auth.uid()) or exists (
    select 1 from public.study_shares s
    where s.student_id = study_progress.student_id
      and s.supporter_id = (select auth.uid())
  )
);
drop policy if exists "student manages own progress" on public.study_progress;
create policy "student manages own progress" on public.study_progress
for all to authenticated using (student_id = (select auth.uid()))
with check (student_id = (select auth.uid()));
drop policy if exists "participants read share links" on public.study_shares;
create policy "participants read share links" on public.study_shares
for select to authenticated using (
  student_id = (select auth.uid()) or supporter_id = (select auth.uid())
);
-- No direct client access to invite rows. RPC functions below perform controlled actions.
revoke all on public.study_invites from anon, authenticated;
grant select on public.study_progress to authenticated;
grant insert, update, delete on public.study_progress to authenticated;
grant select on public.study_shares to authenticated;

create or replace function public.create_study_invite()
returns text language plpgsql security definer set search_path = public
as $$
declare v_code text;
begin
  if auth.uid() is null then raise exception 'You must sign in.'; end if;
  loop
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from public.study_invites where code = v_code);
  end loop;
  insert into public.study_invites(code, student_id, expires_at)
  values (v_code, auth.uid(), now() + interval '24 hours');
  return v_code;
end;
$$;
create or replace function public.redeem_study_invite(p_code text)
returns uuid language plpgsql security definer set search_path = public
as $$
declare v_student uuid;
begin
  if auth.uid() is null then raise exception 'You must sign in.'; end if;
  update public.study_invites
    set redeemed_by = auth.uid()
    where code = upper(trim(p_code))
      and expires_at > now()
      and redeemed_by is null
      and student_id <> auth.uid()
    returning student_id into v_student;
  if v_student is null then raise exception 'Invalid, expired, or already used invitation.'; end if;
  insert into public.study_shares(student_id, supporter_id)
    values (v_student, auth.uid())
    on conflict do nothing;
  return v_student;
end;
$$;
create or replace function public.revoke_study_share(p_supporter_id uuid)
returns boolean language plpgsql security definer set search_path = public
as $$
declare v_count integer;
begin
  if auth.uid() is null then raise exception 'You must sign in.'; end if;
  delete from public.study_shares
   where student_id = auth.uid() and supporter_id = p_supporter_id;
  get diagnostics v_count = row_count;
  return v_count > 0;
end;
$$;
revoke all on function public.create_study_invite() from public;
revoke all on function public.redeem_study_invite(text) from public;
revoke all on function public.revoke_study_share(uuid) from public;
grant execute on function public.create_study_invite() to authenticated;
grant execute on function public.redeem_study_invite(text) to authenticated;
grant execute on function public.revoke_study_share(uuid) to authenticated;
