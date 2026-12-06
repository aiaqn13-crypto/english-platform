-- ============================================================
-- Phase 1: core schema — auth/security + base content tables
-- ============================================================
create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";

-- ---------- enums ----------
do $$ begin
  create type user_role as enum ('owner','admin','user');
exception when duplicate_object then null; end $$;
do $$ begin
  create type account_status as enum ('pending','active','suspended','expired');
exception when duplicate_object then null; end $$;
do $$ begin
  create type cefr_level as enum ('A0','A1','A2','B1','B2','C1');
exception when duplicate_object then null; end $$;

-- ---------- profiles ----------
create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  email         text not null unique,
  full_name     text not null default '',
  phone         text,
  role          user_role not null default 'user',
  status        account_status not null default 'pending',
  expires_at    timestamptz,
  current_level cefr_level,
  daily_hours   smallint check (daily_hours in (1,2,3)),
  max_devices   smallint not null default 2 check (max_devices between 1 and 5),
  request_note  text,
  approved_by   uuid references public.profiles(id),
  approved_at   timestamptz,
  last_login_at timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists profiles_status_idx on public.profiles(status);
create index if not exists profiles_role_idx on public.profiles(role);
create index if not exists profiles_level_idx on public.profiles(current_level);
create index if not exists profiles_created_idx on public.profiles(created_at desc);
create index if not exists profiles_name_trgm on public.profiles using gin (full_name gin_trgm_ops);
create index if not exists profiles_email_trgm on public.profiles using gin (email gin_trgm_ops);

-- ---------- devices (max N per user, enforced in app + trigger) ----------
create table if not exists public.devices (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  fingerprint  text not null,
  label        text,
  user_agent   text,
  last_ip      inet,
  first_seen   timestamptz not null default now(),
  last_seen    timestamptz not null default now(),
  unique (user_id, fingerprint)
);
create index if not exists devices_user_idx on public.devices(user_id);

create or replace function public.enforce_device_limit() returns trigger
language plpgsql as $$
declare cnt int; lim int;
begin
  select max_devices into lim from public.profiles where id = new.user_id;
  select count(*) into cnt from public.devices where user_id = new.user_id;
  if cnt >= coalesce(lim, 2) then
    raise exception 'DEVICE_LIMIT' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists trg_device_limit on public.devices;
create trigger trg_device_limit before insert on public.devices
  for each row execute function public.enforce_device_limit();

-- ---------- sessions (single active session per user) ----------
create table if not exists public.sessions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  device_id   uuid references public.devices(id) on delete set null,
  token_hash  text not null unique,              -- sha256 of the cookie token
  ip          inet,
  user_agent  text,
  created_at  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  expires_at  timestamptz not null default (now() + interval '30 days'),
  revoked_at  timestamptz,
  revoke_reason text
);
create index if not exists sessions_user_active_idx on public.sessions(user_id) where revoked_at is null;
create index if not exists sessions_created_idx on public.sessions(created_at desc);

-- ---------- login attempts & security alerts ----------
create table if not exists public.login_attempts (
  id          bigserial primary key,
  email       text not null,
  user_id     uuid references public.profiles(id) on delete set null,
  ip          inet,
  fingerprint text,
  user_agent  text,
  success     boolean not null,
  reason      text,
  created_at  timestamptz not null default now()
);
create index if not exists login_attempts_user_time_idx on public.login_attempts(user_id, created_at desc);
create index if not exists login_attempts_email_time_idx on public.login_attempts(lower(email), created_at desc);
create index if not exists login_attempts_ip_time_idx on public.login_attempts(ip, created_at desc);

create table if not exists public.security_alerts (
  id          bigserial primary key,
  user_id     uuid references public.profiles(id) on delete cascade,
  kind        text not null,      -- many_ips | many_devices | device_limit | brute_force
  details     jsonb not null default '{}'::jsonb,
  resolved    boolean not null default false,
  resolved_by uuid references public.profiles(id),
  created_at  timestamptz not null default now()
);
create index if not exists security_alerts_open_idx on public.security_alerts(created_at desc) where not resolved;
create index if not exists security_alerts_user_idx on public.security_alerts(user_id, created_at desc);

-- Fast session validation used by middleware (one round-trip). Also touches last_seen (max every 5 min).
create or replace function public.validate_session(p_token_hash text)
returns table(user_id uuid, role user_role, status account_status, full_name text, expires_at timestamptz)
language plpgsql volatile security definer set search_path = public as $$
declare v_sid uuid;
begin
  select s.id into v_sid from sessions s join profiles p on p.id = s.user_id
  where s.token_hash = p_token_hash and s.revoked_at is null and s.expires_at > now()
    and p.status = 'active' and (p.expires_at is null or p.expires_at > now())
  limit 1;
  if v_sid is null then return; end if;
  update sessions set last_seen = now() where id = v_sid and last_seen < now() - interval '5 minutes';
  return query select p.id, p.role, p.status, p.full_name, p.expires_at
    from sessions s join profiles p on p.id = s.user_id where s.id = v_sid;
end $$;
revoke all on function public.validate_session(text) from public, anon, authenticated;
grant execute on function public.validate_session(text) to service_role;

-- ---------- curriculum (base for phase 2) ----------
create table if not exists public.levels (
  id          smallserial primary key,
  code        cefr_level not null unique,
  title_ar    text not null,
  description_ar text,
  sort_order  smallint not null default 0
);

create table if not exists public.units (
  id          uuid primary key default gen_random_uuid(),
  level_id    smallint not null references public.levels(id) on delete cascade,
  title_ar    text not null,
  title_en    text,
  sort_order  int not null default 0,
  published   boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists units_level_order_idx on public.units(level_id, sort_order);

create table if not exists public.lessons (
  id          uuid primary key default gen_random_uuid(),
  unit_id     uuid not null references public.units(id) on delete cascade,
  title_ar    text not null,
  title_en    text,
  kind        text not null default 'grammar', -- grammar|vocab|reading|listening|writing|speaking|test
  content     jsonb not null default '{}'::jsonb,
  sort_order  int not null default 0,
  est_minutes smallint not null default 15,
  published   boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists lessons_unit_order_idx on public.lessons(unit_id, sort_order);

create table if not exists public.exercises (
  id          uuid primary key default gen_random_uuid(),
  lesson_id   uuid not null references public.lessons(id) on delete cascade,
  type        text not null,  -- mcq|order|match|gap|dictation|writing|speaking
  prompt      jsonb not null,
  answer      jsonb,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists exercises_lesson_order_idx on public.exercises(lesson_id, sort_order);

-- ---------- words (Oxford 3000 base for phase 3) ----------
create table if not exists public.words (
  id            uuid primary key default gen_random_uuid(),
  word          text not null,
  pos           text,                 -- part of speech
  level         cefr_level not null,
  rank          int,                  -- importance order
  meaning_ar    text not null,
  ipa_uk        text,
  ipa_us        text,
  audio_uk      text,                 -- storage path (served via signed URL)
  audio_us      text,
  example_en    text,
  example_ar    text,
  example_audio text,
  created_at    timestamptz not null default now(),
  unique (word, pos)
);
create index if not exists words_level_rank_idx on public.words(level, rank);
create index if not exists words_word_trgm on public.words using gin (word gin_trgm_ops);

create table if not exists public.user_words (
  user_id      uuid not null references public.profiles(id) on delete cascade,
  word_id      uuid not null references public.words(id) on delete cascade,
  -- SM-2 style spaced repetition state
  ease         real not null default 2.5,
  interval_days int not null default 0,
  repetitions  int not null default 0,
  due_at       timestamptz not null default now(),
  last_reviewed_at timestamptz,
  added_at     timestamptz not null default now(),
  primary key (user_id, word_id)
);
create index if not exists user_words_due_idx on public.user_words(user_id, due_at);

-- ---------- progress & study time ----------
create table if not exists public.progress (
  user_id      uuid not null references public.profiles(id) on delete cascade,
  lesson_id    uuid not null references public.lessons(id) on delete cascade,
  status       text not null default 'started', -- started|completed
  score        real,
  attempts     int not null default 0,
  completed_at timestamptz,
  updated_at   timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
create index if not exists progress_lesson_idx on public.progress(lesson_id);
create index if not exists progress_completed_idx on public.progress(completed_at) where status = 'completed';

create table if not exists public.study_sessions (
  id          bigserial primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  activity    text not null default 'general', -- words|review|grammar|reading|listening|writing|speaking
  started_at  timestamptz not null default now(),
  ended_at    timestamptz,
  minutes     int not null default 0,
  study_date  date not null default (now() at time zone 'utc')::date
);
create index if not exists study_sessions_user_date_idx on public.study_sessions(user_id, study_date desc);
create index if not exists study_sessions_date_idx on public.study_sessions(study_date);

-- ---------- updated_at trigger ----------
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists trg_profiles_touch on public.profiles;
create trigger trg_profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
drop trigger if exists trg_lessons_touch on public.lessons;
create trigger trg_lessons_touch before update on public.lessons for each row execute function public.touch_updated_at();

-- ---------- stats helper (admin dashboard) ----------
create or replace function public.admin_stats()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'total_users',   (select count(*) from profiles),
    'active_users',  (select count(*) from profiles where status='active'),
    'pending_users', (select count(*) from profiles where status='pending'),
    'suspended_users',(select count(*) from profiles where status='suspended'),
    'dau', (select count(distinct user_id) from study_sessions where study_date = current_date)
,
    'dau_logins', (select count(distinct user_id) from sessions where last_seen > now() - interval '1 day'),
    'mau', (select count(distinct user_id) from sessions where last_seen > now() - interval '30 days'),
    'study_hours_30d', (select coalesce(round(sum(minutes)/60.0, 1), 0) from study_sessions where study_date > current_date - 30),
    'study_hours_total', (select coalesce(round(sum(minutes)/60.0, 1), 0) from study_sessions),
    'levels', (select coalesce(jsonb_object_agg(coalesce(current_level::text,'unset'), c), '{}'::jsonb)
               from (select current_level, count(*) c from profiles where role='user' group by current_level) t),
    'completions', (select count(*) from progress where status='completed'),
    'started', (select count(*) from progress),
    'top_lessons', (select coalesce(jsonb_agg(t), '[]'::jsonb) from (
        select l.id, l.title_ar, count(*) as users
        from progress p join lessons l on l.id = p.lesson_id
        group by l.id, l.title_ar order by count(*) desc limit 10) t),
    'open_alerts', (select count(*) from security_alerts where not resolved)
  );
$$;
revoke all on function public.admin_stats() from public, anon, authenticated;
grant execute on function public.admin_stats() to service_role;

-- ============================================================
-- RLS — the app talks to the DB from the server with the service
-- role (which bypasses RLS). These policies are defence in depth
-- in case the anon key is ever used directly from a browser.
-- ============================================================
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role in ('owner','admin') and status='active');
$$;
create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and status='active'
                 and (expires_at is null or expires_at > now()));
$$;

alter table public.profiles        enable row level security;
alter table public.devices         enable row level security;
alter table public.sessions        enable row level security;
alter table public.login_attempts  enable row level security;
alter table public.security_alerts enable row level security;
alter table public.levels          enable row level security;
alter table public.units           enable row level security;
alter table public.lessons         enable row level security;
alter table public.exercises       enable row level security;
alter table public.words           enable row level security;
alter table public.user_words      enable row level security;
alter table public.progress        enable row level security;
alter table public.study_sessions  enable row level security;

-- profiles: read own; staff read/write all. Users cannot change role/status themselves (no update policy for users).
drop policy if exists profiles_self_read on public.profiles;
create policy profiles_self_read on public.profiles for select using (id = auth.uid() or public.is_staff());
drop policy if exists profiles_staff_write on public.profiles;
create policy profiles_staff_write on public.profiles for all using (public.is_staff()) with check (public.is_staff());

-- devices / sessions: own read; staff all
drop policy if exists devices_read on public.devices;
create policy devices_read on public.devices for select using (user_id = auth.uid() or public.is_staff());
drop policy if exists devices_staff on public.devices;
create policy devices_staff on public.devices for delete using (public.is_staff());
drop policy if exists sessions_read on public.sessions;
create policy sessions_read on public.sessions for select using (user_id = auth.uid() or public.is_staff());

-- security logs: staff only
drop policy if exists login_attempts_staff on public.login_attempts;
create policy login_attempts_staff on public.login_attempts for select using (public.is_staff());
drop policy if exists alerts_staff on public.security_alerts;
create policy alerts_staff on public.security_alerts for all using (public.is_staff()) with check (public.is_staff());

-- content: active users read published; staff manage
drop policy if exists levels_read on public.levels;
create policy levels_read on public.levels for select using (public.is_active_user());
drop policy if exists levels_staff on public.levels;
create policy levels_staff on public.levels for all using (public.is_staff()) with check (public.is_staff());
drop policy if exists units_read on public.units;
create policy units_read on public.units for select using (public.is_active_user() and (published or public.is_staff()));
drop policy if exists units_staff on public.units;
create policy units_staff on public.units for all using (public.is_staff()) with check (public.is_staff());
drop policy if exists lessons_read on public.lessons;
create policy lessons_read on public.lessons for select using (public.is_active_user() and (published or public.is_staff()));
drop policy if exists lessons_staff on public.lessons;
create policy lessons_staff on public.lessons for all using (public.is_staff()) with check (public.is_staff());
drop policy if exists exercises_read on public.exercises;
create policy exercises_read on public.exercises for select using (public.is_active_user());
drop policy if exists exercises_staff on public.exercises;
create policy exercises_staff on public.exercises for all using (public.is_staff()) with check (public.is_staff());
drop policy if exists words_read on public.words;
create policy words_read on public.words for select using (public.is_active_user());
drop policy if exists words_staff on public.words;
create policy words_staff on public.words for all using (public.is_staff()) with check (public.is_staff());

-- per-user data: own rows only (active users); staff read
drop policy if exists user_words_own on public.user_words;
create policy user_words_own on public.user_words for all
  using (user_id = auth.uid() and public.is_active_user()) with check (user_id = auth.uid() and public.is_active_user());
drop policy if exists user_words_staff on public.user_words;
create policy user_words_staff on public.user_words for select using (public.is_staff());
drop policy if exists progress_own on public.progress;
create policy progress_own on public.progress for all
  using (user_id = auth.uid() and public.is_active_user()) with check (user_id = auth.uid() and public.is_active_user());
drop policy if exists progress_staff on public.progress;
create policy progress_staff on public.progress for select using (public.is_staff());
drop policy if exists study_own on public.study_sessions;
create policy study_own on public.study_sessions for all
  using (user_id = auth.uid() and public.is_active_user()) with check (user_id = auth.uid() and public.is_active_user());
drop policy if exists study_staff on public.study_sessions;
create policy study_staff on public.study_sessions for select using (public.is_staff());

-- ---------- seed levels ----------
insert into public.levels (code, title_ar, description_ar, sort_order) values
  ('A0','المستوى صفر','الحروف والأصوات والأساسيات',0),
  ('A1','المبتدئ','جمل بسيطة وتعابير يومية',1),
  ('A2','ما قبل المتوسط','مواقف يومية ووصف بسيط',2),
  ('B1','المتوسط','التعبير عن الرأي والتجارب',3),
  ('B2','فوق المتوسط','نقاشات ونصوص أطول',4),
  ('C1','المتقدم','لغة مرنة ودقيقة',5)
on conflict (code) do nothing;

-- ---------- private storage bucket for audio (served only via signed URLs) ----------
insert into storage.buckets (id, name, public) values ('audio','audio', false)
on conflict (id) do update set public = false;

-- Mark accounts past expires_at as expired (call from a cron / pg_cron: select public.expire_accounts();)
create or replace function public.expire_accounts() returns int language sql security definer set search_path = public as $$
  with u as (update profiles set status='expired' where status='active' and expires_at is not null and expires_at <= now() returning 1)
  select count(*)::int from u;
$$;
revoke all on function public.expire_accounts() from public, anon, authenticated;
grant execute on function public.expire_accounts() to service_role;

-- Explicit API-role grants (needed when the project does not auto-grant new tables to API roles).
-- service_role bypasses RLS and is used only on the server; authenticated stays governed by RLS policies.
grant usage on schema public to service_role, authenticated;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
