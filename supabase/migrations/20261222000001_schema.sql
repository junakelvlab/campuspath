-- CampusPath schema (Supabase / Postgres 17)
-- Shared catalogue tables are public-read (published rows) and admin-write.
-- Private student tables reference auth.users and are protected by RLS keyed on auth.uid().

create extension if not exists pgcrypto with schema extensions;

create schema if not exists app_private;
revoke all on schema app_private from public, anon, authenticated;

-- ---------- roles (no client write access) ----------
create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin')),
  granted_at timestamptz not null default now(),
  granted_by uuid
);

create table if not exists app_private.settings (k text primary key, v text, updated_at timestamptz default now());

-- ---------- profiles ----------
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  country text default 'Nigeria',
  education_system text default 'Nigerian (WAEC/NECO + JAMB UTME)',
  course_id text,
  course_text text check (char_length(course_text) <= 120),
  undecided_course boolean not null default false,
  interests jsonb not null default '[]'::jsonb,
  institution_id text,
  alt_institution_ids jsonb not null default '[]'::jsonb,
  undecided_institution boolean not null default false,
  programme_id text,
  academic_session text check (char_length(academic_session) <= 20),
  stage text check (stage in ('exploring','preparing_jamb','sat_jamb','awaiting_results','awaiting_admission','admitted','clearance','enrolled')),
  goals jsonb not null default '[]'::jsonb,
  admission_route text not null default 'utme' check (admission_route in ('utme','de')),
  onboarding_step int not null default 0 check (onboarding_step between 0 and 7),
  onboarding_draft jsonb,
  onboarding_completed_at timestamptz,
  checker_input jsonb,
  theme text not null default 'dark' check (theme in ('dark','light')),
  reduce_motion boolean not null default false,
  currency text not null default 'NGN' check (char_length(currency) = 3),
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- catalogue ----------
create table if not exists public.institutions (
  id text primary key default gen_random_uuid()::text,
  slug text not null unique,
  name text not null,
  acronym text,
  ownership text check (ownership in ('federal','state','private')),
  category text default 'university' check (category in ('university','university_of_technology','university_of_agriculture','specialised')),
  state text, city text, campus text,
  website text, admission_portal text, contact_info text, faculties text,
  admission_pathways text, screening_info text, fees_info text, accommodation_info text,
  application_process text, supporting_docs text,
  status text not null default 'published' check (status in ('draft','published','archived')),
  source_url text, academic_session text,
  verification_status text not null default 'awaiting' check (verification_status in ('verified','awaiting','historical','institution_confirmation')),
  checked_at timestamptz, published_at timestamptz, review_at timestamptz,
  notes text, flag text check (flag is null or flag in ('stale','conflicting','needs_review')),
  updated_at timestamptz not null default now(), updated_by uuid
);
create index if not exists idx_inst_state on public.institutions(state);
create index if not exists idx_inst_name on public.institutions(lower(name));

create table if not exists public.courses (
  id text primary key default gen_random_uuid()::text,
  slug text not null unique,
  name text not null,
  field text, overview text, study_areas text, careers text, interests text,
  tech_profile jsonb,
  status text not null default 'published' check (status in ('draft','published','archived')),
  source_url text, academic_session text,
  verification_status text not null default 'awaiting' check (verification_status in ('verified','awaiting','historical','institution_confirmation')),
  checked_at timestamptz, published_at timestamptz, review_at timestamptz,
  notes text, flag text check (flag is null or flag in ('stale','conflicting','needs_review')),
  updated_at timestamptz not null default now(), updated_by uuid
);

create table if not exists public.course_aliases (
  id text primary key default gen_random_uuid()::text,
  alias text not null,
  course_id text not null references public.courses(id) on delete cascade,
  status text not null default 'published' check (status in ('draft','published','archived')),
  updated_at timestamptz not null default now(), updated_by uuid
);
create index if not exists idx_alias on public.course_aliases(lower(alias));

create table if not exists public.programmes (
  id text primary key default gen_random_uuid()::text,
  institution_id text not null references public.institutions(id) on delete cascade,
  course_id text references public.courses(id) on delete set null,
  name text not null,
  faculty text, department text, jamb_code text, duration text, qualification text,
  overview text, cutoff_info text, screening_info text,
  status text not null default 'published' check (status in ('draft','published','archived')),
  source_url text, academic_session text,
  verification_status text not null default 'awaiting' check (verification_status in ('verified','awaiting','historical','institution_confirmation')),
  checked_at timestamptz, published_at timestamptz, review_at timestamptz,
  notes text, flag text check (flag is null or flag in ('stale','conflicting','needs_review')),
  updated_at timestamptz not null default now(), updated_by uuid
);
create index if not exists idx_prog_inst on public.programmes(institution_id);
create index if not exists idx_prog_course on public.programmes(course_id);

create table if not exists public.requirement_sets (
  id text primary key default gen_random_uuid()::text,
  scope text not null check (scope in ('jamb_general','institution')),
  course_id text references public.courses(id) on delete cascade,
  programme_id text references public.programmes(id) on delete cascade,
  route text not null check (route in ('utme','de')),
  rules jsonb not null default '{}'::jsonb,
  summary text,
  status text not null default 'published' check (status in ('draft','published','archived')),
  source_url text, academic_session text,
  verification_status text not null default 'awaiting' check (verification_status in ('verified','awaiting','historical','institution_confirmation')),
  checked_at timestamptz, published_at timestamptz, review_at timestamptz,
  notes text, flag text check (flag is null or flag in ('stale','conflicting','needs_review')),
  updated_at timestamptz not null default now(), updated_by uuid,
  check ((scope = 'jamb_general' and course_id is not null) or (scope = 'institution' and programme_id is not null))
);
create index if not exists idx_req_prog on public.requirement_sets(programme_id);
create index if not exists idx_req_course on public.requirement_sets(course_id);

create table if not exists public.academic_sessions (
  id text primary key default gen_random_uuid()::text,
  label text not null unique,
  phase text not null default 'upcoming' check (phase in ('historical','current','upcoming')),
  notes text,
  status text not null default 'published' check (status in ('draft','published','archived')),
  updated_at timestamptz not null default now(), updated_by uuid
);

create table if not exists public.key_dates (
  id text primary key default gen_random_uuid()::text,
  title text not null, category text, academic_session text,
  start_date date, end_date date,
  date_status text not null default 'not_announced' check (date_status in ('confirmed','not_announced','historical')),
  institution_id text references public.institutions(id) on delete cascade,
  details text,
  status text not null default 'published' check (status in ('draft','published','archived')),
  source_url text,
  verification_status text not null default 'awaiting' check (verification_status in ('verified','awaiting','historical','institution_confirmation')),
  checked_at timestamptz, published_at timestamptz, review_at timestamptz,
  notes text, flag text check (flag is null or flag in ('stale','conflicting','needs_review')),
  updated_at timestamptz not null default now(), updated_by uuid
);

create table if not exists public.resources (
  id text primary key default gen_random_uuid()::text,
  course_id text references public.courses(id) on delete cascade,
  topic text, title text not null, provider text, url text not null,
  level text check (level is null or level in ('beginner','intermediate','advanced')),
  format text, language text default 'English',
  cost_status text not null default 'unverified' check (cost_status in ('free_verified','paid','freemium','unverified')),
  status text not null default 'published' check (status in ('draft','published','archived')),
  checked_at timestamptz, notes text, flag text check (flag is null or flag in ('stale','conflicting','needs_review')),
  updated_at timestamptz not null default now(), updated_by uuid
);

create table if not exists public.roadmap_steps (
  id text primary key default gen_random_uuid()::text,
  course_id text not null references public.courses(id) on delete cascade,
  phase text not null, sort int not null default 0,
  title text not null, description text, practice text,
  resource_ids jsonb not null default '[]'::jsonb,
  status text not null default 'published' check (status in ('draft','published','archived')),
  updated_at timestamptz not null default now(), updated_by uuid
);

create table if not exists public.equipment_catalog (
  id text primary key default gen_random_uuid()::text,
  name text not null, category text not null default 'laptop',
  cpu text, ram_gb int, storage_gb int, storage_type text, os text,
  condition text check (condition is null or condition in ('new','used','refurbished')),
  seller text, price_ngn int, price_checked_at timestamptz, source_url text,
  spec_completeness text check (spec_completeness is null or spec_completeness in ('complete','partial','unknown')),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  verification_status text not null default 'awaiting' check (verification_status in ('verified','awaiting','historical','institution_confirmation')),
  checked_at timestamptz, notes text, flag text check (flag is null or flag in ('stale','conflicting','needs_review')),
  updated_at timestamptz not null default now(), updated_by uuid,
  check (price_ngn is null or (price_checked_at is not null and source_url is not null))
);

create table if not exists public.checklist_templates (
  id text primary key default gen_random_uuid()::text,
  scope text not null check (scope in ('starter','course','institution')),
  course_id text references public.courses(id) on delete cascade,
  institution_id text references public.institutions(id) on delete cascade,
  category text not null, title text not null,
  priority text not null default 'recommended' check (priority in ('essential','recommended','optional')),
  note text, sort int not null default 0, source_url text,
  status text not null default 'published' check (status in ('draft','published','archived')),
  updated_at timestamptz not null default now(), updated_by uuid,
  check (scope <> 'institution' or source_url is not null)
);

create table if not exists public.guide_articles (
  id text primary key default gen_random_uuid()::text,
  section text not null, title text not null, body text not null,
  scope text not null default 'general' check (scope in ('general','institution','official')),
  institution_id text references public.institutions(id) on delete cascade,
  sort int not null default 0, source_url text,
  verification_status text not null default 'awaiting' check (verification_status in ('verified','awaiting','historical','institution_confirmation')),
  checked_at timestamptz,
  status text not null default 'published' check (status in ('draft','published','archived')),
  updated_at timestamptz not null default now(), updated_by uuid
);

-- ---------- reports & audit ----------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  kind text not null default 'inaccuracy' check (kind in ('inaccuracy','support','other')),
  entity_type text check (char_length(entity_type) <= 40),
  entity_id text check (char_length(entity_id) <= 80),
  page_url text check (char_length(page_url) <= 300),
  message text not null check (char_length(message) between 10 and 2000),
  status text not null default 'open' check (status in ('open','in_review','resolved','dismissed')),
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  entity_type text not null,
  entity_id text,
  before_json jsonb,
  after_json jsonb,
  at timestamptz not null default now()
);
create index if not exists idx_audit_at on public.audit_log(at desc);

-- ---------- private student data ----------
create table if not exists public.shortlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  institution_id text not null references public.institutions(id) on delete cascade,
  programme_id text references public.programmes(id) on delete set null,
  note text check (char_length(note) <= 1000),
  jamb_choice int check (jamb_choice between 1 and 4),
  version int not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists idx_shortlist_user on public.shortlist(user_id);
create unique index if not exists uq_shortlist on public.shortlist(user_id, institution_id, coalesce(programme_id, ''));

create table if not exists public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  template_id text,
  category text not null check (char_length(category) <= 60),
  title text not null check (char_length(title) between 1 and 200),
  done boolean not null default false,
  priority text not null default 'recommended' check (priority in ('essential','recommended','optional')),
  est_price int check (est_price >= 0), actual_price int check (actual_price >= 0),
  note text check (char_length(note) <= 1000),
  due_date date,
  is_custom boolean not null default true,
  sort int not null default 0,
  version int not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists idx_check_user on public.checklist_items(user_id);
create unique index if not exists uq_check_tpl on public.checklist_items(user_id, template_id) where template_id is not null;

create table if not exists public.budget_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  currency text not null default 'NGN' check (char_length(currency) = 3),
  total_budget bigint check (total_budget >= 0),
  version int not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists idx_budget_user on public.budget_plans(user_id);

create table if not exists public.budget_entries (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.budget_plans(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category text not null check (char_length(category) <= 60),
  label text not null check (char_length(label) between 1 and 120),
  estimated bigint check (estimated >= 0), actual bigint check (actual >= 0),
  recurrence text not null default 'one_time' check (recurrence in ('one_time','monthly','per_semester','per_session')),
  source_note text check (char_length(source_note) <= 300),
  version int not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists idx_bentry_plan on public.budget_entries(plan_id);

create table if not exists public.saved_equipment (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  catalog_id text,
  name text not null check (char_length(name) between 1 and 120),
  category text default 'laptop',
  cpu text, ram_gb int check (ram_gb between 0 and 1024), storage_gb int check (storage_gb between 0 and 100000), storage_type text, os text,
  condition text, seller text,
  price_ngn bigint check (price_ngn >= 0), price_date date,
  source_url text check (source_url is null or source_url ~* '^https?://'),
  note text check (char_length(note) <= 1000),
  version int not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists idx_equip_user on public.saved_equipment(user_id);

create table if not exists public.learning_progress (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  step_id text not null references public.roadmap_steps(id) on delete cascade,
  state text not null default 'todo' check (state in ('todo','in_progress','done')),
  bookmarked boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, step_id)
);

create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  due_date date,
  done boolean not null default false,
  note text check (char_length(note) <= 1000),
  key_date_id text,
  version int not null default 1,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists idx_rem_user on public.reminders(user_id);
