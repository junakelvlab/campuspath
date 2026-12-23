-- Functions and triggers. SECURITY DEFINER functions pin search_path.

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.user_roles where user_id = auth.uid() and role = 'admin') $$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- Profile row created for every new auth user.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (user_id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'full_name', ''), 120))
  on conflict (user_id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Version + updated_at bump for optimistic concurrency on private tables.
create or replace function public.bump_version()
returns trigger language plpgsql set search_path = public
as $$
begin
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end $$;

-- Catalogue: stamp updated_at/updated_by, set published_at on first publish.
create or replace function public.stamp_catalogue()
returns trigger language plpgsql set search_path = public
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;

-- Audit trail for every catalogue write (runs as definer so clients never write audit_log directly).
create or replace function public.audit_catalogue()
returns trigger language plpgsql security definer set search_path = public
as $$
declare act text;
begin
  act := lower(tg_op);
  if tg_op = 'UPDATE' and (to_jsonb(new) ? 'status') and (to_jsonb(old)->>'status') is distinct from (to_jsonb(new)->>'status') then
    act := case to_jsonb(new)->>'status' when 'published' then 'publish' when 'archived' then 'archive' else 'unpublish' end;
  end if;
  insert into public.audit_log (actor_id, action, entity_type, entity_id, before_json, after_json)
  values (auth.uid(), act, tg_table_name,
          coalesce(to_jsonb(new)->>'id', to_jsonb(old)->>'id', to_jsonb(new)->>'user_id', to_jsonb(old)->>'user_id'),
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('UPDATE','INSERT') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['shortlist','checklist_items','budget_plans','budget_entries','saved_equipment','reminders','profiles'] loop
    execute format('drop trigger if exists trg_version on public.%I', t);
    execute format('create trigger trg_version before update on public.%I for each row execute function public.bump_version()', t);
  end loop;
  foreach t in array array['institutions','courses','course_aliases','programmes','requirement_sets','academic_sessions','key_dates','resources','roadmap_steps','equipment_catalog','checklist_templates','guide_articles'] loop
    execute format('drop trigger if exists trg_stamp on public.%I', t);
    execute format('create trigger trg_stamp before insert or update on public.%I for each row execute function public.stamp_catalogue()', t);
    execute format('drop trigger if exists trg_audit on public.%I', t);
    execute format('create trigger trg_audit after insert or update or delete on public.%I for each row execute function public.audit_catalogue()', t);
  end loop;
  execute 'drop trigger if exists trg_audit on public.user_roles';
  execute 'create trigger trg_audit after insert or update or delete on public.user_roles for each row execute function public.audit_catalogue()';
  execute 'drop trigger if exists trg_audit on public.reports';
  execute 'create trigger trg_audit after update on public.reports for each row execute function public.audit_catalogue()';
end $$;

-- Reports: users may only create open reports for themselves (or anonymously).
create or replace function public.reports_guard()
returns trigger language plpgsql set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.user_id := auth.uid();
    new.status := 'open';
    new.admin_note := null;
    new.created_at := now();
    -- light abuse guard: max 10 reports per signed-in user per hour
    if auth.uid() is not null and (select count(*) from public.reports where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 10 then
      raise exception 'Too many reports. Please try later.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists trg_reports_guard on public.reports;
create trigger trg_reports_guard before insert or update on public.reports for each row execute function public.reports_guard();

-- Self-service account deletion: removes the auth user, which cascades to every private table.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth
as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not signed in'; end if;
  insert into public.audit_log (actor_id, action, entity_type, entity_id) values (null, 'account_deleted', 'users', uid::text);
  delete from auth.users where id = uid;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Admin bootstrap: an allow-listed email (private schema, not client-writable) receives the
-- admin role automatically once that account's email address is confirmed.
create table if not exists app_private.admin_allowlist (email text primary key, added_at timestamptz not null default now());

create or replace function public.grant_allowlisted_admin()
returns trigger language plpgsql security definer set search_path = public, app_private
as $$
begin
  if new.email_confirmed_at is not null
     and (tg_op = 'INSERT' or old.email_confirmed_at is null)
     and exists (select 1 from app_private.admin_allowlist a where lower(a.email) = lower(new.email)) then
    insert into public.user_roles (user_id, role, granted_by) values (new.id, 'admin', null) on conflict (user_id) do nothing;
  end if;
  return new;
end $$;
drop trigger if exists on_auth_user_confirmed on auth.users;
create trigger on_auth_user_confirmed after insert or update of email_confirmed_at on auth.users
  for each row execute function public.grant_allowlisted_admin();

-- Admin helpers (every call re-checks is_admin()).
create or replace function public.admin_list_users(q text default null)
returns table (id uuid, email text, full_name text, role text, email_confirmed_at timestamptz, created_at timestamptz, last_sign_in_at timestamptz)
language plpgsql security definer set search_path = public, auth
as $$
begin
  if not public.is_admin() then raise exception 'Administrator access required'; end if;
  return query
    select u.id, u.email::text, p.full_name, coalesce(r.role, 'student'), u.email_confirmed_at, u.created_at, u.last_sign_in_at
    from auth.users u left join public.profiles p on p.user_id = u.id left join public.user_roles r on r.user_id = u.id
    where q is null or u.email ilike '%' || q || '%' or p.full_name ilike '%' || q || '%'
    order by u.created_at desc limit 200;
end $$;
revoke all on function public.admin_list_users(text) from public, anon;
grant execute on function public.admin_list_users(text) to authenticated;

create or replace function public.admin_set_role(target uuid, make_admin boolean)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Administrator access required'; end if;
  if target = auth.uid() and not make_admin then raise exception 'You cannot remove your own administrator role'; end if;
  if make_admin then
    insert into public.user_roles (user_id, role, granted_by) values (target, 'admin', auth.uid()) on conflict (user_id) do nothing;
  else
    delete from public.user_roles where user_id = target;
  end if;
end $$;
revoke all on function public.admin_set_role(uuid, boolean) from public, anon;
grant execute on function public.admin_set_role(uuid, boolean) to authenticated;

create or replace function public.admin_overview()
returns jsonb language plpgsql security definer set search_path = public, auth
as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'Administrator access required'; end if;
  select jsonb_build_object(
    'users', (select count(*) from auth.users),
    'verified_users', (select count(*) from auth.users where email_confirmed_at is not null),
    'admins', (select count(*) from public.user_roles),
    'open_reports', (select count(*) from public.reports where status in ('open','in_review')),
    'institutions', (select jsonb_build_object('n', count(*), 'verified', count(*) filter (where verification_status = 'verified')) from public.institutions),
    'programmes', (select jsonb_build_object('n', count(*), 'verified', count(*) filter (where verification_status = 'verified')) from public.programmes),
    'requirement_sets', (select jsonb_build_object('n', count(*), 'verified', count(*) filter (where verification_status = 'verified')) from public.requirement_sets),
    'key_dates', (select jsonb_build_object('n', count(*), 'verified', count(*) filter (where verification_status = 'verified')) from public.key_dates),
    'stale', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (
        select 'institutions' as entity, id, name as label, checked_at, review_at, flag from public.institutions where flag is not null or review_at < now() or checked_at < now() - interval '365 days'
        union all select 'programmes', id, name, checked_at, review_at, flag from public.programmes where flag is not null or review_at < now() or checked_at < now() - interval '365 days'
        union all select 'requirement_sets', id, coalesce(summary, id), checked_at, review_at, flag from public.requirement_sets where flag is not null or review_at < now() or checked_at < now() - interval '365 days'
        union all select 'key_dates', id, title, checked_at, review_at, flag from public.key_dates where flag is not null or review_at < now()
        limit 100) x)
  ) into r;
  return r;
end $$;
revoke all on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;
