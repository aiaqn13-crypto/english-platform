-- ============================================================
-- Phase 2: curriculum, exercises, placement & level-end tests,
-- user levels, study plan, daily plan, streaks, goals, points, badges.
-- Same model as phase 1: the app reaches the DB only from the server
-- with the service role (after session validation); RLS below is
-- defence in depth for the anon/authenticated roles.
-- ============================================================

-- ---------- extend base content tables (created in 0001) ----------
alter table public.units   add column if not exists description_ar text;
alter table public.units   add column if not exists updated_at timestamptz not null default now();
alter table public.lessons add column if not exists summary_ar text;
alter table public.exercises add column if not exists points smallint not null default 1 check (points between 0 and 20);
alter table public.exercises add column if not exists explanation_ar text;
alter table public.exercises add column if not exists updated_at timestamptz not null default now();
do $$ begin
  alter table public.exercises add constraint exercises_type_chk
    check (type in ('mcq','order','match','gap','dictation','writing','speaking'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.lessons add constraint lessons_kind_chk
    check (kind in ('grammar','vocab','reading','listening','writing','speaking','phonics','test'));
exception when duplicate_object then null; end $$;
create index if not exists units_published_idx on public.units(level_id, sort_order) where published;
create index if not exists lessons_published_idx on public.lessons(unit_id, sort_order) where published;

drop trigger if exists trg_units_touch on public.units;
create trigger trg_units_touch before update on public.units for each row execute function public.touch_updated_at();
drop trigger if exists trg_exercises_touch on public.exercises;
create trigger trg_exercises_touch before update on public.exercises for each row execute function public.touch_updated_at();

-- progress (lesson completion) gets best score + minutes
alter table public.progress add column if not exists best_score real;
alter table public.progress add column if not exists minutes int not null default 0;
alter table public.progress add column if not exists started_at timestamptz not null default now();
create index if not exists progress_user_status_idx on public.progress(user_id, status);

-- ---------- exercise attempts ----------
create table if not exists public.exercise_attempts (
  id          bigserial primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  lesson_id   uuid not null references public.lessons(id) on delete cascade,
  correct     boolean not null,
  response    jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists exercise_attempts_user_lesson_idx on public.exercise_attempts(user_id, lesson_id, created_at desc);
create index if not exists exercise_attempts_exercise_idx on public.exercise_attempts(exercise_id);

-- ---------- tests: placement + level-end ----------
create table if not exists public.level_tests (
  id          uuid primary key default gen_random_uuid(),
  level       cefr_level not null unique,
  title_ar    text not null,
  pass_score  smallint not null default 70 check (pass_score between 1 and 100),
  published   boolean not null default true,
  created_at  timestamptz not null default now()
);

-- kind = 'placement' (level = difficulty of the question) or 'level' (level-end test of that level)
create table if not exists public.test_questions (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('placement','level')),
  level       cefr_level not null,
  type        text not null check (type in ('mcq','gap','order','match','dictation')),
  prompt      jsonb not null,
  answer      jsonb not null,
  sort_order  int not null default 0,
  published   boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists test_questions_kind_level_idx on public.test_questions(kind, level, sort_order) where published;

create table if not exists public.test_attempts (
  id          bigserial primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  kind        text not null check (kind in ('placement','level')),
  level       cefr_level,               -- level tested (level test) or placed level (placement)
  score       real not null,
  passed      boolean not null default false,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists test_attempts_user_idx on public.test_attempts(user_id, kind, created_at desc);

-- ---------- user levels (gating) ----------
create table if not exists public.user_levels (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  level       cefr_level not null,
  source      text not null default 'placement', -- placement|start|level_test|admin
  unlocked_at timestamptz not null default now(),
  passed_at   timestamptz,
  test_score  real,
  primary key (user_id, level)
);

-- ---------- study plan & daily plan ----------
create table if not exists public.study_plans (
  user_id          uuid primary key references public.profiles(id) on delete cascade,
  daily_hours      smallint not null default 1 check (daily_hours in (1,2,3)),
  timezone         text not null default 'Asia/Riyadh',
  reminder_enabled boolean not null default false,
  reminder_time    time not null default '19:00',
  updated_at       timestamptz not null default now()
);
drop trigger if exists trg_study_plans_touch on public.study_plans;
create trigger trg_study_plans_touch before update on public.study_plans for each row execute function public.touch_updated_at();

create table if not exists public.daily_plan_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  plan_date   date not null,
  kind        text not null check (kind in ('words','review','grammar','reading','listening','writing','speaking')),
  title_ar    text not null,
  minutes     smallint not null check (minutes between 1 and 240),
  href        text,
  sort_order  smallint not null default 0,
  done_at     timestamptz,
  unique (user_id, plan_date, kind)
);
create index if not exists daily_plan_user_date_idx on public.daily_plan_items(user_id, plan_date);

-- ---------- streaks, goals, points, badges ----------
create table if not exists public.user_stats (
  user_id          uuid primary key references public.profiles(id) on delete cascade,
  points           int not null default 0,
  current_streak   int not null default 0,
  longest_streak   int not null default 0,
  last_active_date date,
  updated_at       timestamptz not null default now()
);
create index if not exists user_stats_points_idx on public.user_stats(points desc);

create table if not exists public.daily_goals (
  user_id         uuid not null references public.profiles(id) on delete cascade,
  goal_date       date not null,
  target_minutes  smallint not null default 60,
  done_minutes    int not null default 0,
  target_lessons  smallint not null default 1,
  done_lessons    int not null default 0,
  achieved_at     timestamptz,
  primary key (user_id, goal_date)
);

create table if not exists public.point_events (
  id          bigserial primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  points      int not null,
  reason      text not null,   -- exercise|lesson|plan_item|goal|level_test|placement|badge
  ref         text not null,   -- dedupe key: one award per (user, reason, ref)
  created_at  timestamptz not null default now(),
  unique (user_id, reason, ref)
);
create index if not exists point_events_user_idx on public.point_events(user_id, created_at desc);

create table if not exists public.badges (
  code        text primary key,
  title_ar    text not null,
  description_ar text not null,
  icon        text not null default '🏅',
  sort_order  smallint not null default 0
);
create table if not exists public.user_badges (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  badge_code  text not null references public.badges(code) on delete cascade,
  earned_at   timestamptz not null default now(),
  primary key (user_id, badge_code)
);

-- ============================================================
-- Functions (service_role only)
-- ============================================================

-- Grants badges whose rules are satisfied. Returns newly earned codes.
create or replace function public.check_badges(p_user uuid) returns text[]
language plpgsql security definer set search_path = public as $$
declare s user_stats; v_lessons int; v_new text[] := '{}'; v_code text;
begin
  select * into s from user_stats where user_id = p_user;
  select count(*) into v_lessons from progress where user_id = p_user and status = 'completed';
  for v_code in
    select c from (values
      ('first_lesson', v_lessons >= 1),
      ('lessons_10',   v_lessons >= 10),
      ('streak_3',     coalesce(s.longest_streak,0) >= 3),
      ('streak_7',     coalesce(s.longest_streak,0) >= 7),
      ('streak_30',    coalesce(s.longest_streak,0) >= 30),
      ('points_100',   coalesce(s.points,0) >= 100),
      ('points_1000',  coalesce(s.points,0) >= 1000),
      ('placement',    exists (select 1 from test_attempts where user_id = p_user and kind = 'placement')),
      ('first_goal',   exists (select 1 from daily_goals where user_id = p_user and achieved_at is not null)),
      ('level_passed', exists (select 1 from user_levels where user_id = p_user and passed_at is not null))
    ) as r(c, ok) where ok
  loop
    insert into user_badges (user_id, badge_code) values (p_user, v_code) on conflict do nothing;
    if found then v_new := v_new || v_code; end if;
  end loop;
  return v_new;
end $$;

-- One atomic call for any learning activity:
--  * awards points once per (reason, ref) (dedupe; p_points may be 0)
--  * updates streak using the user's local date p_date
--  * adds minutes / lessons to the daily goal, awards goal bonus once
--  * checks badges
create or replace function public.record_activity(
  p_user uuid, p_date date, p_points int, p_reason text, p_ref text,
  p_minutes int default 0, p_lessons int default 0, p_target_minutes int default 60)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_awarded int := 0; s user_stats; g daily_goals; v_goal_new boolean := false; v_badges text[];
begin
  p_minutes := greatest(0, least(coalesce(p_minutes,0), 240));
  if p_points > 0 then
    insert into point_events (user_id, points, reason, ref) values (p_user, p_points, p_reason, p_ref)
      on conflict (user_id, reason, ref) do nothing;
    if found then v_awarded := p_points; end if;
  end if;

  insert into user_stats (user_id) values (p_user) on conflict do nothing;
  select * into s from user_stats where user_id = p_user for update;
  if s.last_active_date is null or s.last_active_date < p_date - 1 then
    s.current_streak := 1;
  elsif s.last_active_date = p_date - 1 then
    s.current_streak := s.current_streak + 1;
  end if;  -- same day (or clock skew into the past): unchanged
  update user_stats set
    points = points + v_awarded,
    current_streak = s.current_streak,
    longest_streak = greatest(longest_streak, s.current_streak),
    last_active_date = greatest(coalesce(last_active_date, p_date), p_date),
    updated_at = now()
  where user_id = p_user;

  insert into daily_goals (user_id, goal_date, target_minutes) values (p_user, p_date, p_target_minutes)
    on conflict (user_id, goal_date) do nothing;
  update daily_goals set done_minutes = done_minutes + p_minutes, done_lessons = done_lessons + greatest(0, p_lessons)
    where user_id = p_user and goal_date = p_date returning * into g;
  if g.achieved_at is null and g.done_minutes >= g.target_minutes and g.done_lessons >= g.target_lessons then
    update daily_goals set achieved_at = now() where user_id = p_user and goal_date = p_date;
    insert into point_events (user_id, points, reason, ref) values (p_user, 20, 'goal', p_date::text)
      on conflict do nothing;
    if found then update user_stats set points = points + 20 where user_id = p_user; v_awarded := v_awarded + 20; end if;
    v_goal_new := true;
  end if;

  if p_minutes > 0 then
    insert into study_sessions (user_id, activity, minutes, study_date, ended_at)
      values (p_user, coalesce(nullif(split_part(p_reason, ':', 2), ''), p_reason), p_minutes, p_date, now());
  end if;

  v_badges := check_badges(p_user);
  return jsonb_build_object('awarded', v_awarded, 'goal_achieved', v_goal_new, 'new_badges', to_jsonb(v_badges));
end $$;

revoke all on function public.check_badges(uuid) from public, anon, authenticated;
revoke all on function public.record_activity(uuid, date, int, text, text, int, int, int) from public, anon, authenticated;
grant execute on function public.check_badges(uuid) to service_role;
grant execute on function public.record_activity(uuid, date, int, text, text, int, int, int) to service_role;

-- ============================================================
-- RLS
-- ============================================================
alter table public.exercise_attempts enable row level security;
alter table public.level_tests       enable row level security;
alter table public.test_questions    enable row level security;
alter table public.test_attempts     enable row level security;
alter table public.user_levels       enable row level security;
alter table public.study_plans       enable row level security;
alter table public.daily_plan_items  enable row level security;
alter table public.user_stats        enable row level security;
alter table public.daily_goals       enable row level security;
alter table public.point_events      enable row level security;
alter table public.badges            enable row level security;
alter table public.user_badges       enable row level security;

-- Exercise answers live in exercises.answer / test_questions.answer and are graded on the
-- server only. Tighten phase-1 policy: plain users can no longer read exercises directly.
drop policy if exists exercises_read on public.exercises;

-- content / catalogue
drop policy if exists level_tests_read on public.level_tests;
create policy level_tests_read on public.level_tests for select using (public.is_active_user() and (published or public.is_staff()));
drop policy if exists level_tests_staff on public.level_tests;
create policy level_tests_staff on public.level_tests for all using (public.is_staff()) with check (public.is_staff());
drop policy if exists test_questions_staff on public.test_questions;
create policy test_questions_staff on public.test_questions for all using (public.is_staff()) with check (public.is_staff());
drop policy if exists badges_read on public.badges;
create policy badges_read on public.badges for select using (public.is_active_user());
drop policy if exists badges_staff on public.badges;
create policy badges_staff on public.badges for all using (public.is_staff()) with check (public.is_staff());

-- per-user, read own (writes only through the server: grading / gating must not be forgeable)
do $$ declare t text; begin
  foreach t in array array['exercise_attempts','test_attempts','user_levels','user_stats','daily_goals','point_events','user_badges'] loop
    execute format('drop policy if exists %1$s_own_read on public.%1$s', t);
    execute format('create policy %1$s_own_read on public.%1$s for select using ((user_id = auth.uid() and public.is_active_user()) or public.is_staff())', t);
  end loop;
end $$;
-- per-user, own read/write (preferences & plan checklist)
do $$ declare t text; begin
  foreach t in array array['study_plans','daily_plan_items'] loop
    execute format('drop policy if exists %1$s_own on public.%1$s', t);
    execute format('create policy %1$s_own on public.%1$s for all using (user_id = auth.uid() and public.is_active_user()) with check (user_id = auth.uid() and public.is_active_user())', t);
    execute format('drop policy if exists %1$s_staff on public.%1$s', t);
    execute format('create policy %1$s_staff on public.%1$s for select using (public.is_staff())', t);
  end loop;
end $$;
-- phase-1 progress_own allowed users to write their own completion; make it read-only.
drop policy if exists progress_own on public.progress;
create policy progress_own on public.progress for select using (user_id = auth.uid() and public.is_active_user());

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- ============================================================
-- Seed: badges
-- ============================================================
insert into public.badges (code, title_ar, description_ar, icon, sort_order) values
  ('placement',   'البداية',          'أكملت اختبار تحديد المستوى',          '🧭', 1),
  ('first_lesson','الدرس الأول',       'أكملت أول درس',                       '🎯', 2),
  ('lessons_10',  'عشرة دروس',        'أكملت 10 دروس',                       '📚', 3),
  ('first_goal',  'هدف اليوم',        'حققت هدفك اليومي لأول مرة',           '✅', 4),
  ('streak_3',    '3 أيام متتالية',    'درست 3 أيام متتالية',                 '🔥', 5),
  ('streak_7',    'أسبوع كامل',       'درست 7 أيام متتالية',                 '🔥', 6),
  ('streak_30',   'شهر من الالتزام',   'درست 30 يوماً متتالياً',              '🏆', 7),
  ('points_100',  '100 نقطة',         'جمعت 100 نقطة',                       '⭐', 8),
  ('points_1000', '1000 نقطة',        'جمعت 1000 نقطة',                      '🌟', 9),
  ('level_passed','اجتياز مستوى',      'نجحت في اختبار نهاية مستوى',          '🎓', 10)
on conflict (code) do update set title_ar = excluded.title_ar, description_ar = excluded.description_ar, icon = excluded.icon;

-- ============================================================
-- Seed: sample curriculum A0 + A1 (fixed ids => idempotent)
-- Lesson content: { explanation_ar, examples: [{en, ar}], tips_ar }
-- Exercise formats (prompt / answer):
--   mcq       {question, options[]}            / {index}
--   order     {instruction, translation_ar}    / {sentence}
--   match     {instruction}                    / {pairs: [[left, right], ...]}
--   gap       {text (use ___), hint}           / {accept: [...]}
--   dictation {audio (storage path), say}      / {accept: [...]}
-- ============================================================
insert into public.units (id, level_id, title_ar, title_en, description_ar, sort_order, published) values
  ('b0000000-0000-4000-8000-000000000001', (select id from levels where code='A0'), 'الحروف والأصوات', 'Letters & Sounds', 'تعرّف على الحروف الإنجليزية وأصواتها', 1, true),
  ('b0000000-0000-4000-8000-000000000002', (select id from levels where code='A0'), 'التحية والتعارف', 'Greetings', 'أول جمل تقولها بالإنجليزية', 2, true),
  ('b0000000-0000-4000-8000-000000000003', (select id from levels where code='A1'), 'الفعل to be', 'The verb to be', 'am / is / are في الإثبات والنفي والسؤال', 1, true),
  ('b0000000-0000-4000-8000-000000000004', (select id from levels where code='A1'), 'المضارع البسيط', 'Present Simple', 'الحديث عن العادات والحقائق', 2, true)
on conflict (id) do nothing;

insert into public.lessons (id, unit_id, title_ar, title_en, kind, sort_order, est_minutes, published, summary_ar, content) values
('c0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','الحروف الإنجليزية (A–Z)','The Alphabet','phonics',1,15,true,
 'الحروف الـ 26 وأسماؤها',
 jsonb_build_object('explanation_ar', E'تتكون اللغة الإنجليزية من 26 حرفاً، ولكل حرف شكل كبير (Capital) وشكل صغير (small).\nالحروف المتحركة (Vowels) خمسة: A E I O U، وباقي الحروف ساكنة (Consonants).\nتُكتب الإنجليزية من اليسار إلى اليمين، ويبدأ أول حرف في الجملة وأسماء الأشخاص والأماكن بحرف كبير.',
  'examples', jsonb_build_array(jsonb_build_object('en','A a — apple','ar','تفاحة'), jsonb_build_object('en','B b — book','ar','كتاب'), jsonb_build_object('en','C c — cat','ar','قطة'), jsonb_build_object('en','My name is Ali.','ar','اسمي علي.')),
  'tips_ar','اكتب الحروف بخط يدك مرتين يومياً في الأسبوع الأول.')),
('c0000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-000000000001','أصوات الحروف المتحركة','Vowel Sounds','phonics',2,15,true,
 'الأصوات القصيرة لـ a e i o u',
 jsonb_build_object('explanation_ar', E'لكل حرف متحرك صوت قصير شائع جداً:\na كما في cat (قريب من فتحة ممدودة قليلاً)، e كما في bed، i كما في sit (كسرة)، o كما في hot، u كما في cup (قريب من فتحة قصيرة).\nالكلمة القصيرة على وزن ساكن+متحرك+ساكن غالباً تُنطق بالصوت القصير.',
  'examples', jsonb_build_array(jsonb_build_object('en','cat — bed — sit — hot — cup','ar','قطة — سرير — يجلس — حار — كوب'), jsonb_build_object('en','The cat is on the bed.','ar','القطة على السرير.')),
  'tips_ar','ردّد الكلمات بصوت عالٍ وقارن نطقك.')),
('c0000000-0000-4000-8000-000000000003','b0000000-0000-4000-8000-000000000002','التحيات الأساسية','Basic Greetings','vocab',1,15,true,
 'Hello, Good morning, How are you?',
 jsonb_build_object('explanation_ar', E'نستخدم Hello وHi للتحية في أي وقت (Hi أقل رسمية).\nGood morning صباحاً، Good afternoon بعد الظهر، Good evening مساءً، وGood night عند النوم أو الوداع ليلاً.\nللسؤال عن الحال: How are you? والرد: I''m fine, thank you. And you?',
  'examples', jsonb_build_array(jsonb_build_object('en','Hello! How are you?','ar','مرحباً! كيف حالك؟'), jsonb_build_object('en','I''m fine, thank you.','ar','أنا بخير، شكراً لك.'), jsonb_build_object('en','Good morning, teacher.','ar','صباح الخير يا أستاذ.')),
  'tips_ar','Good night ليست تحية لقاء، بل للوداع.')),
('c0000000-0000-4000-8000-000000000004','b0000000-0000-4000-8000-000000000002','التعريف بالنفس','Introducing Yourself','speaking',2,20,true,
 'My name is… / I am from…',
 jsonb_build_object('explanation_ar', E'للتعريف بنفسك: My name is + اسمك، أو I''m + اسمك.\nللحديث عن بلدك: I''m from + البلد.\nللسؤال: What''s your name? و Where are you from?\nوعند التعارف نقول: Nice to meet you. والرد: Nice to meet you, too.',
  'examples', jsonb_build_array(jsonb_build_object('en','My name is Sara.','ar','اسمي سارة.'), jsonb_build_object('en','I''m from Egypt.','ar','أنا من مصر.'), jsonb_build_object('en','Nice to meet you.','ar','تشرفت بمعرفتك.')),
  'tips_ar','')),
('c0000000-0000-4000-8000-000000000005','b0000000-0000-4000-8000-000000000003','am / is / are في الإثبات','To be: affirmative','grammar',1,20,true,
 'I am, you are, he is…',
 jsonb_build_object('explanation_ar', E'الفعل to be يعني «يكون» ولا يُترجم غالباً إلى العربية، لكنه ضروري في الجملة الإنجليزية.\nI ← am\nHe / She / It ← is\nYou / We / They ← are\nالاختصارات: I''m، he''s، she''s، it''s، you''re، we''re، they''re.\nلا يمكن أن تقول I student؛ الصحيح: I am a student.',
  'examples', jsonb_build_array(jsonb_build_object('en','I am a student.','ar','أنا طالب.'), jsonb_build_object('en','She is a doctor.','ar','هي طبيبة.'), jsonb_build_object('en','They are at home.','ar','هم في البيت.')),
  'tips_ar','تذكّر: العربية تحذف «يكون» في المضارع، الإنجليزية لا تحذفه أبداً.')),
('c0000000-0000-4000-8000-000000000006','b0000000-0000-4000-8000-000000000003','النفي والسؤال مع to be','To be: negative & questions','grammar',2,20,true,
 'I am not / Is he…?',
 jsonb_build_object('explanation_ar', E'النفي: نضيف not بعد الفعل: I am not، he is not (isn''t)، they are not (aren''t).\nالسؤال: نقدّم الفعل على الفاعل: Are you a teacher? Is she happy?\nالإجابة القصيرة: Yes, I am. / No, she isn''t.',
  'examples', jsonb_build_array(jsonb_build_object('en','He isn''t tired.','ar','هو ليس متعباً.'), jsonb_build_object('en','Are you ready?','ar','هل أنت مستعد؟'), jsonb_build_object('en','Yes, I am.','ar','نعم، أنا كذلك.')),
  'tips_ar','لا نختصر في الإجابة القصيرة المثبتة: Yes, I am (وليس Yes, I''m).')),
('c0000000-0000-4000-8000-000000000007','b0000000-0000-4000-8000-000000000004','المضارع البسيط: الإثبات','Present simple: affirmative','grammar',1,25,true,
 'I work / she works',
 jsonb_build_object('explanation_ar', E'نستخدم المضارع البسيط للعادات والروتين والحقائق الثابتة.\nالتركيب: الفاعل + الفعل الأساسي: I work, you play, they live.\nمع he / she / it نضيف s للفعل: she works، he plays.\nإذا انتهى الفعل بـ s, sh, ch, x, o نضيف es: watches، goes. وإذا انتهى بحرف ساكن + y نحوّلها ies: study ← studies.\nكلمات مرافقة: every day، usually، always، often، never.',
  'examples', jsonb_build_array(jsonb_build_object('en','I drink tea every morning.','ar','أشرب الشاي كل صباح.'), jsonb_build_object('en','She works in a bank.','ar','هي تعمل في بنك.'), jsonb_build_object('en','The sun rises in the east.','ar','تشرق الشمس من الشرق.')),
  'tips_ar','أكثر خطأ شائع: نسيان s مع he/she/it.')),
('c0000000-0000-4000-8000-000000000008','b0000000-0000-4000-8000-000000000004','المضارع البسيط: النفي والسؤال','Present simple: negative & questions','grammar',2,25,true,
 'don''t / doesn''t / Do you…?',
 jsonb_build_object('explanation_ar', E'النفي: don''t + الفعل الأساسي (I, you, we, they)، و doesn''t + الفعل الأساسي (he, she, it) — وتُحذف s من الفعل.\nالسؤال: Do / Does + الفاعل + الفعل الأساسي؟\nمثال: Does he play football? Yes, he does. / No, he doesn''t.',
  'examples', jsonb_build_array(jsonb_build_object('en','I don''t like coffee.','ar','لا أحب القهوة.'), jsonb_build_object('en','She doesn''t eat meat.','ar','هي لا تأكل اللحم.'), jsonb_build_object('en','Do you speak English?','ar','هل تتحدث الإنجليزية؟')),
  'tips_ar','بعد does / doesn''t الفعل دائماً بدون s: She doesn''t works ✗'))
on conflict (id) do nothing;

insert into public.exercises (id, lesson_id, type, prompt, answer, sort_order, explanation_ar) values
-- L1 alphabet
('e0000000-0000-4000-8000-000000000101','c0000000-0000-4000-8000-000000000001','mcq','{"question":"كم عدد الحروف في اللغة الإنجليزية؟","options":["24","26","28","30"]}','{"index":1}',1,'الإنجليزية 26 حرفاً.'),
('e0000000-0000-4000-8000-000000000102','c0000000-0000-4000-8000-000000000001','mcq','{"question":"أيّ مجموعة كلها حروف متحركة (Vowels)؟","options":["A B C D E","A E I O U","B C D F G","A E I K U"]}','{"index":1}',2,null),
('e0000000-0000-4000-8000-000000000103','c0000000-0000-4000-8000-000000000001','match','{"instruction":"صِل الحرف الكبير بالحرف الصغير"}','{"pairs":[["G","g"],["Q","q"],["D","d"],["B","b"]]}',3,null),
('e0000000-0000-4000-8000-000000000104','c0000000-0000-4000-8000-000000000001','gap','{"text":"A, B, C, ___, E","hint":"الحرف الرابع"}','{"accept":["D","d"]}',4,null),
('e0000000-0000-4000-8000-000000000105','c0000000-0000-4000-8000-000000000001','dictation','{"say":"cat"}','{"accept":["cat"]}',5,'cat = قطة'),
-- L2 vowels
('e0000000-0000-4000-8000-000000000201','c0000000-0000-4000-8000-000000000002','mcq','{"question":"ما الحرف المتحرك في كلمة cup؟","options":["c","u","p"]}','{"index":1}',1,null),
('e0000000-0000-4000-8000-000000000202','c0000000-0000-4000-8000-000000000002','match','{"instruction":"صِل الكلمة بمعناها"}','{"pairs":[["cat","قطة"],["bed","سرير"],["hot","حار"],["cup","كوب"]]}',2,null),
('e0000000-0000-4000-8000-000000000203','c0000000-0000-4000-8000-000000000002','gap','{"text":"The c___t is on the bed.","hint":"قطة"}','{"accept":["a"]}',3,null),
('e0000000-0000-4000-8000-000000000204','c0000000-0000-4000-8000-000000000002','dictation','{"say":"sit"}','{"accept":["sit"]}',4,null),
-- L3 greetings
('e0000000-0000-4000-8000-000000000301','c0000000-0000-4000-8000-000000000003','mcq','{"question":"ماذا تقول صباحاً؟","options":["Good night","Good morning","Good evening"]}','{"index":1}',1,null),
('e0000000-0000-4000-8000-000000000302','c0000000-0000-4000-8000-000000000003','order','{"instruction":"رتّب الكلمات لتكوين جملة","translation_ar":"كيف حالك؟"}','{"sentence":"How are you?"}',2,null),
('e0000000-0000-4000-8000-000000000303','c0000000-0000-4000-8000-000000000003','match','{"instruction":"صِل التحية بمعناها"}','{"pairs":[["Hello","مرحباً"],["Good night","تصبح على خير"],["Thank you","شكراً"]]}',3,null),
('e0000000-0000-4000-8000-000000000304','c0000000-0000-4000-8000-000000000003','gap','{"text":"I''m fine, thank ___.","hint":"لك"}','{"accept":["you"]}',4,null),
('e0000000-0000-4000-8000-000000000305','c0000000-0000-4000-8000-000000000003','dictation','{"say":"Good morning"}','{"accept":["good morning"]}',5,null),
-- L4 introductions
('e0000000-0000-4000-8000-000000000401','c0000000-0000-4000-8000-000000000004','order','{"instruction":"رتّب الجملة","translation_ar":"اسمي سارة."}','{"sentence":"My name is Sara."}',1,null),
('e0000000-0000-4000-8000-000000000402','c0000000-0000-4000-8000-000000000004','mcq','{"question":"الرد على Nice to meet you هو:","options":["Good night","Nice to meet you, too.","I am fine."]}','{"index":1}',2,null),
('e0000000-0000-4000-8000-000000000403','c0000000-0000-4000-8000-000000000004','gap','{"text":"I''m ___ Egypt.","hint":"من"}','{"accept":["from"]}',3,null),
('e0000000-0000-4000-8000-000000000404','c0000000-0000-4000-8000-000000000004','dictation','{"say":"Where are you from?"}','{"accept":["where are you from"]}',4,null),
-- L5 to be +
('e0000000-0000-4000-8000-000000000501','c0000000-0000-4000-8000-000000000005','mcq','{"question":"She ___ a doctor.","options":["am","is","are"]}','{"index":1}',1,'مع she نستخدم is.'),
('e0000000-0000-4000-8000-000000000502','c0000000-0000-4000-8000-000000000005','gap','{"text":"They ___ at home.","hint":"am / is / are"}','{"accept":["are"]}',2,null),
('e0000000-0000-4000-8000-000000000503','c0000000-0000-4000-8000-000000000005','match','{"instruction":"صِل الضمير بالفعل المناسب"}','{"pairs":[["I","am"],["He","is"],["We","are"]]}',3,null),
('e0000000-0000-4000-8000-000000000504','c0000000-0000-4000-8000-000000000005','order','{"instruction":"رتّب الجملة","translation_ar":"أنا طالب."}','{"sentence":"I am a student."}',4,null),
('e0000000-0000-4000-8000-000000000505','c0000000-0000-4000-8000-000000000005','dictation','{"say":"We are friends."}','{"accept":["we are friends","we''re friends"]}',5,null),
-- L6 to be - ?
('e0000000-0000-4000-8000-000000000601','c0000000-0000-4000-8000-000000000006','mcq','{"question":"اختر السؤال الصحيح:","options":["You are ready?","Are you ready?","Ready you are?"]}','{"index":1}',1,null),
('e0000000-0000-4000-8000-000000000602','c0000000-0000-4000-8000-000000000006','gap','{"text":"He ___ tired. (نفي)","hint":"is not"}','{"accept":["isn''t","is not"]}',2,null),
('e0000000-0000-4000-8000-000000000603','c0000000-0000-4000-8000-000000000006','order','{"instruction":"رتّب السؤال","translation_ar":"هل هي سعيدة؟"}','{"sentence":"Is she happy?"}',3,null),
('e0000000-0000-4000-8000-000000000604','c0000000-0000-4000-8000-000000000006','mcq','{"question":"Are you a teacher? — No, I ___.","options":["am","am not","not"]}','{"index":1}',4,null),
-- L7 present simple +
('e0000000-0000-4000-8000-000000000701','c0000000-0000-4000-8000-000000000007','mcq','{"question":"She ___ in a bank.","options":["work","works","working"]}','{"index":1}',1,'مع she نضيف s.'),
('e0000000-0000-4000-8000-000000000702','c0000000-0000-4000-8000-000000000007','gap','{"text":"He ___ TV every evening. (watch)","hint":"watch + es"}','{"accept":["watches"]}',2,null),
('e0000000-0000-4000-8000-000000000703','c0000000-0000-4000-8000-000000000007','match','{"instruction":"صِل الفعل بصيغته مع he"}','{"pairs":[["go","goes"],["study","studies"],["play","plays"]]}',3,null),
('e0000000-0000-4000-8000-000000000704','c0000000-0000-4000-8000-000000000007','order','{"instruction":"رتّب الجملة","translation_ar":"أشرب الشاي كل صباح."}','{"sentence":"I drink tea every morning."}',4,null),
('e0000000-0000-4000-8000-000000000705','c0000000-0000-4000-8000-000000000007','dictation','{"say":"She reads books."}','{"accept":["she reads books"]}',5,null),
-- L8 present simple - ?
('e0000000-0000-4000-8000-000000000801','c0000000-0000-4000-8000-000000000008','mcq','{"question":"She ___ eat meat.","options":["don''t","doesn''t","isn''t"]}','{"index":1}',1,null),
('e0000000-0000-4000-8000-000000000802','c0000000-0000-4000-8000-000000000008','gap','{"text":"___ you speak English?","hint":"Do / Does"}','{"accept":["Do"]}',2,null),
('e0000000-0000-4000-8000-000000000803','c0000000-0000-4000-8000-000000000008','order','{"instruction":"رتّب السؤال","translation_ar":"هل يلعب كرة القدم؟"}','{"sentence":"Does he play football?"}',3,null),
('e0000000-0000-4000-8000-000000000804','c0000000-0000-4000-8000-000000000008','mcq','{"question":"اختر الجملة الصحيحة:","options":["He doesn''t likes tea.","He doesn''t like tea.","He don''t like tea."]}','{"index":1}',4,null)
on conflict (id) do nothing;

-- ---------- level-end tests ----------
insert into public.level_tests (level, title_ar, pass_score) values
  ('A0','اختبار نهاية المستوى صفر',70), ('A1','اختبار نهاية مستوى المبتدئ',70)
on conflict (level) do nothing;

insert into public.test_questions (id, kind, level, type, prompt, answer, sort_order) values
-- placement (ordered by difficulty)
('f0000000-0000-4000-8000-000000000001','placement','A0','mcq','{"question":"Which letter comes after C?","options":["B","D","E"]}','{"index":1}',1),
('f0000000-0000-4000-8000-000000000002','placement','A0','mcq','{"question":"ما معنى Hello؟","options":["وداعاً","مرحباً","شكراً"]}','{"index":1}',2),
('f0000000-0000-4000-8000-000000000003','placement','A0','mcq','{"question":"ما معنى book؟","options":["قلم","كتاب","باب"]}','{"index":1}',3),
('f0000000-0000-4000-8000-000000000011','placement','A1','mcq','{"question":"She ___ a teacher.","options":["am","is","are"]}','{"index":1}',4),
('f0000000-0000-4000-8000-000000000012','placement','A1','mcq','{"question":"They ___ football every Friday.","options":["plays","play","playing"]}','{"index":1}',5),
('f0000000-0000-4000-8000-000000000013','placement','A1','gap','{"text":"___ you like coffee?","hint":"Do / Does"}','{"accept":["do"]}',6),
('f0000000-0000-4000-8000-000000000021','placement','A2','mcq','{"question":"Yesterday I ___ to the market.","options":["go","went","gone"]}','{"index":1}',7),
('f0000000-0000-4000-8000-000000000022','placement','A2','mcq','{"question":"This book is ___ than that one.","options":["interesting","more interesting","most interesting"]}','{"index":1}',8),
('f0000000-0000-4000-8000-000000000023','placement','A2','mcq','{"question":"Look! It ___ .","options":["rains","is raining","rained"]}','{"index":1}',9),
('f0000000-0000-4000-8000-000000000031','placement','B1','mcq','{"question":"I have lived here ___ 2015.","options":["for","since","from"]}','{"index":1}',10),
('f0000000-0000-4000-8000-000000000032','placement','B1','mcq','{"question":"If it rains, we ___ at home.","options":["stay","will stay","would stay"]}','{"index":1}',11),
('f0000000-0000-4000-8000-000000000033','placement','B1','mcq','{"question":"The letter ___ by my sister.","options":["wrote","was written","has write"]}','{"index":1}',12),
('f0000000-0000-4000-8000-000000000041','placement','B2','mcq','{"question":"If I ___ you, I would accept the offer.","options":["am","were","will be"]}','{"index":1}',13),
('f0000000-0000-4000-8000-000000000042','placement','B2','mcq','{"question":"She suggested ___ a taxi.","options":["to take","taking","take"]}','{"index":1}',14),
('f0000000-0000-4000-8000-000000000043','placement','B2','mcq','{"question":"By next year, they ___ the bridge.","options":["will finish","will have finished","finish"]}','{"index":1}',15),
-- level-end A0
('f0000000-0000-4000-8000-000000000101','level','A0','mcq','{"question":"How many vowels are there? (A E I O U)","options":["4","5","6"]}','{"index":1}',1),
('f0000000-0000-4000-8000-000000000102','level','A0','mcq','{"question":"ماذا تقول عند النوم؟","options":["Good morning","Good night","Hello"]}','{"index":1}',2),
('f0000000-0000-4000-8000-000000000103','level','A0','gap','{"text":"My ___ is Ali.","hint":"اسم"}','{"accept":["name"]}',3),
('f0000000-0000-4000-8000-000000000104','level','A0','order','{"instruction":"رتّب","translation_ar":"تشرفت بمعرفتك."}','{"sentence":"Nice to meet you."}',4),
('f0000000-0000-4000-8000-000000000105','level','A0','match','{"instruction":"صِل"}','{"pairs":[["cat","قطة"],["book","كتاب"],["cup","كوب"]]}',5),
-- level-end A1
('f0000000-0000-4000-8000-000000000201','level','A1','mcq','{"question":"We ___ students.","options":["is","am","are"]}','{"index":2}',1),
('f0000000-0000-4000-8000-000000000202','level','A1','gap','{"text":"He ___ (study) English every day.","hint":"study"}','{"accept":["studies"]}',2),
('f0000000-0000-4000-8000-000000000203','level','A1','mcq','{"question":"___ she live in Cairo?","options":["Do","Does","Is"]}','{"index":1}',3),
('f0000000-0000-4000-8000-000000000204','level','A1','order','{"instruction":"رتّب","translation_ar":"لا أحب القهوة."}','{"sentence":"I don''t like coffee."}',4),
('f0000000-0000-4000-8000-000000000205','level','A1','mcq','{"question":"Is he tired? — No, he ___.","options":["isn''t","doesn''t","not"]}','{"index":0}',5)
on conflict (id) do nothing;
