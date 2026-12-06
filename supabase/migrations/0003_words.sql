-- ============================================================
-- Phase 3: words (Oxford 3000) + "my words" with SM-2 spaced repetition.
-- The base tables were sketched in 0001; this migration is idempotent and
-- completes them (create-if-missing + add columns + indexes + RLS).
-- Same model as before: the app talks to the DB only from the server with
-- the service role after validating the session; RLS is defence in depth.
-- ============================================================
create extension if not exists "pg_trgm";

create table if not exists public.words (
  id            uuid primary key default gen_random_uuid(),
  word          text not null,
  pos           text,
  level         cefr_level not null,
  rank          int,
  meaning_ar    text not null,
  ipa_uk        text,
  ipa_us        text,
  audio_uk      text,
  audio_us      text,
  example_en    text,
  example_ar    text,
  example_audio text,
  created_at    timestamptz not null default now(),
  unique (word, pos)
);
alter table public.words add column if not exists meanings_ar text[] not null default '{}'; -- extra senses
alter table public.words add column if not exists source text not null default 'oxford3000';
alter table public.words add column if not exists updated_at timestamptz not null default now();
do $$ begin
  alter table public.words add constraint words_level_chk check (level in ('A1','A2','B1','B2','C1'));
exception when duplicate_object then null; end $$;

create index if not exists words_level_rank_idx on public.words(level, rank);
create index if not exists words_rank_idx on public.words(rank);
create index if not exists words_word_trgm on public.words using gin (word gin_trgm_ops);
create index if not exists words_meaning_trgm on public.words using gin (meaning_ar gin_trgm_ops);
create index if not exists words_pos_idx on public.words(pos);

drop trigger if exists trg_words_touch on public.words;
create trigger trg_words_touch before update on public.words for each row execute function public.touch_updated_at();

create table if not exists public.user_words (
  user_id       uuid not null references public.profiles(id) on delete cascade,
  word_id       uuid not null references public.words(id) on delete cascade,
  ease          real not null default 2.5,
  interval_days int not null default 0,
  repetitions   int not null default 0,
  due_at        timestamptz not null default now(),
  last_reviewed_at timestamptz,
  added_at      timestamptz not null default now(),
  primary key (user_id, word_id)
);
-- SM-2 extras
alter table public.user_words add column if not exists lapses int not null default 0;
alter table public.user_words add column if not exists last_grade smallint;         -- 0 again,1 hard,2 good,3 easy
alter table public.user_words add column if not exists reviews int not null default 0;
do $$ begin
  alter table public.user_words add constraint user_words_ease_chk check (ease >= 1.3 and ease <= 5);
exception when duplicate_object then null; end $$;
create index if not exists user_words_due_idx on public.user_words(user_id, due_at);
create index if not exists user_words_added_idx on public.user_words(user_id, added_at desc);
create index if not exists user_words_word_idx on public.user_words(word_id);

-- review log (stats + analytics; one row per graded card)
create table if not exists public.word_reviews (
  id          bigserial primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  word_id     uuid not null references public.words(id) on delete cascade,
  grade       smallint not null check (grade between 0 and 3),
  interval_days int not null,
  ease        real not null,
  reviewed_at timestamptz not null default now()
);
create index if not exists word_reviews_user_time_idx on public.word_reviews(user_id, reviewed_at desc);

-- ---------- RLS ----------
alter table public.words        enable row level security;
alter table public.user_words   enable row level security;
alter table public.word_reviews enable row level security;

drop policy if exists words_read on public.words;
create policy words_read on public.words for select using (public.is_active_user());
drop policy if exists words_staff on public.words;
create policy words_staff on public.words for all using (public.is_staff()) with check (public.is_staff());

drop policy if exists user_words_own on public.user_words;
create policy user_words_own on public.user_words for all
  using (user_id = auth.uid() and public.is_active_user()) with check (user_id = auth.uid() and public.is_active_user());
drop policy if exists user_words_staff on public.user_words;
create policy user_words_staff on public.user_words for select using (public.is_staff());

drop policy if exists word_reviews_own on public.word_reviews;
create policy word_reviews_own on public.word_reviews for select using (user_id = auth.uid() and public.is_active_user());
drop policy if exists word_reviews_staff on public.word_reviews;
create policy word_reviews_staff on public.word_reviews for select using (public.is_staff());

-- counts per level for the words page (one cheap call)
create or replace function public.word_level_counts() returns table(level cefr_level, n bigint)
language sql stable security definer set search_path = public as $$
  select level, count(*) from public.words group by level order by level;
$$;
revoke all on function public.word_level_counts() from public, anon, authenticated;
grant execute on function public.word_level_counts() to service_role;
