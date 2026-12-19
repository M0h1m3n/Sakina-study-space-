-- One-click shared-space linking.
-- The student explicitly consents by pressing the Share space button.
-- This resolves the only account marked with study_role='supporter'.

drop function if exists public.link_shared_space(text);

create or replace function public.link_shared_space()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student uuid := auth.uid();
  v_supporter uuid;
  v_role text;
  v_count integer;
begin
  if v_student is null then
    raise exception 'You must be signed in';
  end if;

  select coalesce(u.raw_user_meta_data->>'study_role','')
    into v_role
    from auth.users u
   where u.id = v_student;

  if v_role <> 'student' then
    raise exception 'Only the student account can share this space';
  end if;

  select count(*), min(u.id::text)::uuid
    into v_count, v_supporter
    from auth.users u
   where u.raw_user_meta_data->>'study_role' = 'supporter';

  if v_count = 0 then
    raise exception 'No supporter account is configured yet. The supporter must sign in and choose Supporter first.';
  elsif v_count > 1 then
    raise exception 'More than one supporter account exists. The site owner must configure the intended supporter account before one-click linking.';
  end if;

  if v_supporter = v_student then
    raise exception 'The student and supporter accounts must be different';
  end if;

  insert into public.study_links(student_id, supporter_id, status)
  values (v_student, v_supporter, 'approved')
  on conflict (student_id, supporter_id)
  do update set status = 'approved';

  return true;
end;
$$;

revoke all on function public.link_shared_space() from public, anon;
grant execute on function public.link_shared_space() to authenticated;
