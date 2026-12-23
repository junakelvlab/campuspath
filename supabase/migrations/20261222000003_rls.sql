-- Row Level Security. Identity always comes from auth.uid(); no policy trusts a client-supplied user id.

-- Private student tables: owner-only for every operation.
do $$
declare t text;
begin
  foreach t in array array['shortlist','checklist_items','budget_plans','budget_entries','saved_equipment','learning_progress','reminders'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('drop policy if exists owner_select on public.%I', t);
    execute format('drop policy if exists owner_insert on public.%I', t);
    execute format('drop policy if exists owner_update on public.%I', t);
    execute format('drop policy if exists owner_delete on public.%I', t);
    execute format('create policy owner_select on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy owner_insert on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy owner_update on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create policy owner_delete on public.%I for delete to authenticated using (user_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- A budget entry may only point at the caller's own plan.
drop policy if exists owner_insert on public.budget_entries;
create policy owner_insert on public.budget_entries for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.budget_plans p where p.id = plan_id and p.user_id = (select auth.uid())));
drop policy if exists owner_update on public.budget_entries;
create policy owner_update on public.budget_entries for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (select 1 from public.budget_plans p where p.id = plan_id and p.user_id = (select auth.uid())));

-- Profiles: owner read/update only (rows are created by the signup trigger; deleted with the auth user).
alter table public.profiles enable row level security;
alter table public.profiles force row level security;
drop policy if exists profile_select on public.profiles;
drop policy if exists profile_update on public.profiles;
create policy profile_select on public.profiles for select to authenticated using (user_id = (select auth.uid()));
create policy profile_update on public.profiles for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.profiles from anon;
revoke insert, delete on public.profiles from authenticated;

-- Roles: a user can see their own role; nobody can write through the API.
alter table public.user_roles enable row level security;
alter table public.user_roles force row level security;
drop policy if exists roles_select on public.user_roles;
create policy roles_select on public.user_roles for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
revoke insert, update, delete on public.user_roles from anon, authenticated;

-- Shared catalogue: published rows are public; admins see everything and are the only writers.
do $$
declare t text;
begin
  foreach t in array array['institutions','courses','course_aliases','programmes','requirement_sets','academic_sessions','key_dates','resources','roadmap_steps','equipment_catalog','checklist_templates','guide_articles'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists public_read on public.%I', t);
    execute format('drop policy if exists admin_insert on public.%I', t);
    execute format('drop policy if exists admin_update on public.%I', t);
    execute format('drop policy if exists admin_delete on public.%I', t);
    execute format('create policy public_read on public.%I for select to anon, authenticated using (status = ''published'' or public.is_admin())', t);
    execute format('create policy admin_insert on public.%I for insert to authenticated with check (public.is_admin())', t);
    execute format('create policy admin_update on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t);
    execute format('create policy admin_delete on public.%I for delete to authenticated using (public.is_admin())', t);
    execute format('revoke insert, update, delete on public.%I from anon', t);
  end loop;
end $$;

-- Reports: anyone may submit; submitters read their own; admins read and update all.
alter table public.reports enable row level security;
drop policy if exists report_insert on public.reports;
drop policy if exists report_select on public.reports;
drop policy if exists report_update on public.reports;
create policy report_insert on public.reports for insert to anon, authenticated with check (true);
create policy report_select on public.reports for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
create policy report_update on public.reports for update to authenticated using (public.is_admin()) with check (public.is_admin());
revoke update, delete on public.reports from anon;

-- Audit log: admins read; writes only via SECURITY DEFINER triggers.
alter table public.audit_log enable row level security;
drop policy if exists audit_select on public.audit_log;
create policy audit_select on public.audit_log for select to authenticated using (public.is_admin());
revoke insert, update, delete on public.audit_log from anon, authenticated;
