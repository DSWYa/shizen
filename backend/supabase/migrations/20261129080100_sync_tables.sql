-- SHIZEN: user-owned synced tables. One table per SYNC_TABLES entry in
-- engine/src/types.ts. Column names and shapes match the TypeScript *Row types.
--
-- Every table has the SyncRow columns:
--   id uuid (client generated), user_id (forced to auth.uid()), created_at,
--   updated_at (server assigned), rev (server incremented), deleted_at (tombstone).
--
-- Cross-row references (media.series_id, media_segments.media_id, lesson ids)
-- deliberately have no foreign keys: rows are created offline and pushed in
-- any order, so a child row may reach the server before its parent.

-- ---------------------------------------------------------------------------
-- Shared trigger functions
-- ---------------------------------------------------------------------------

-- BEFORE INSERT: never trust the client's user_id, rev or updated_at.
create function private.sync_row_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    new.user_id := auth.uid();
  elsif new.user_id is null then
    raise exception 'user_id is required' using errcode = '23502';
  end if;
  new.created_at := coalesce(new.created_at, now());
  -- clock_timestamp() (not now()) so rows written in one batch get distinct,
  -- ordered timestamps for cursor-based pulls.
  new.updated_at := clock_timestamp();
  new.rev := 1;
  return new;
end;
$$;

-- BEFORE UPDATE: user_id and id are immutable; the server owns updated_at/rev.
create function private.sync_row_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'user_id cannot be changed' using errcode = '42501';
  end if;
  if new.id is distinct from old.id then
    raise exception 'id cannot be changed' using errcode = '42501';
  end if;
  new.created_at := old.created_at;
  new.updated_at := clock_timestamp();
  new.rev := old.rev + 1;
  return new;
end;
$$;

-- BEFORE UPDATE on append-only tables: the only allowed change is setting
-- deleted_at (tombstoning). Re-sending identical content is a harmless no-op.
create function private.append_only_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  ignored text[] := array['deleted_at', 'updated_at', 'rev', 'created_at'];
begin
  if (to_jsonb(new) - ignored) is distinct from (to_jsonb(old) - ignored) then
    raise exception '% is append-only: only deleted_at may be set', tg_table_name
      using errcode = '42501';
  end if;
  if old.deleted_at is not null and new.deleted_at is distinct from old.deleted_at then
    raise exception '% is append-only: a tombstone cannot be changed or removed', tg_table_name
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.sync_row_before_insert() from public, anon, authenticated;
revoke all on function private.sync_row_before_update() from public, anon, authenticated;
revoke all on function private.append_only_before_update() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.user_preferences (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  rev bigint not null default 1,
  deleted_at timestamptz,
  daily_mode text not null default 'normal' check (daily_mode in ('low_energy', 'normal', 'deep_dive')),
  interests text[] not null default '{}',
  immersion_level double precision not null default 0 check (immersion_level >= 0 and immersion_level <= 1),
  show_romaji boolean not null default false,
  priority_weights jsonb check (priority_weights is null or jsonb_typeof(priority_weights) = 'object'),
  script_thresholds jsonb check (script_thresholds is null or jsonb_typeof(script_thresholds) = 'object'),
  desired_retention double precision not null default 0.9 check (desired_retention > 0 and desired_retention < 1),
  constraint user_preferences_one_per_user unique (user_id)
);

create table public.user_vocabulary (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  rev bigint not null default 1,
  deleted_at timestamptz,
  item_id text not null,
  status text not null check (status in ('unseen', 'introduced', 'learning', 'known', 'ignored')),
  intent_override text check (intent_override in ('active', 'passive', 'recognition')),
  first_seen_at timestamptz,
  media_encounters integer not null default 0 check (media_encounters >= 0),
  notes text,
  constraint user_vocabulary_user_item unique (user_id, item_id)
);

create table public.review_schedule (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  rev bigint not null default 1,
  deleted_at timestamptz,
  item_id text not null,
  skill text not null check (skill in ('reading', 'listening', 'recall', 'written_production', 'spoken_production', 'grammar_application', 'handwriting')),
  memory jsonb not null check (jsonb_typeof(memory) = 'object'),
  successful_recalls integer not null default 0 check (successful_recalls >= 0),
  suspended boolean not null default false,
  constraint review_schedule_user_item_skill unique (user_id, item_id, skill)
);

create table public.review_events (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  rev bigint not null default 1,
  deleted_at timestamptz,
  item_id text not null,
  skill text not null check (skill in ('reading', 'listening', 'recall', 'written_production', 'spoken_production', 'grammar_application', 'handwriting')),
  grade text not null check (grade in ('again', 'hard', 'good', 'easy')),
  reviewed_at timestamptz not null,
  exercise_type text not null check (exercise_type in (
    'listen_comprehend', 'read_comprehend', 'meaning_recall', 'form_recall', 'cloze_produce',
    'translate_en_ja', 'sentence_build', 'free_production', 'shadowing', 'speak_response',
    'kana_handwriting', 'kanji_reading', 'conversation_turn')),
  sentence_id text,
  errors text[] not null default '{}' check (errors <@ array[
    'typo', 'vocabulary', 'particle', 'conjugation', 'grammar', 'unnatural', 'register',
    'kana_shape', 'kanji_reading']::text[]),
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  lesson_id text,
  -- The learner saw a hint before answering.
  hinted boolean not null default false
);

create table public.lessons (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  rev bigint not null default 1,
  deleted_at timestamptz,
  mode text not null check (mode in ('low_energy', 'normal', 'deep_dive')),
  lesson_template_id text,
  started_at timestamptz not null,
  completed_at timestamptz,
  summary jsonb not null default '{"newItems": [], "reviewedItems": []}' check (jsonb_typeof(summary) = 'object')
);

create table public.writing_entries (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  rev bigint not null default 1,
  deleted_at timestamptz,
  kind text not null check (kind in ('journal', 'exercise', 'sentence')),
  prompt text,
  original text not null,
  corrected text,
  corrections jsonb not null default '[]' check (jsonb_typeof(corrections) = 'array'),
  item_ids text[] not null default '{}',
  corrected_by text check (corrected_by in ('self', 'rule', 'claude', 'human'))
);

create table public.handwriting_attempts (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  rev bigint not null default 1,
  deleted_at timestamptz,
  kana_id text not null,
  prompt text not null,
  self_grade text not null check (self_grade in ('again', 'hard', 'good', 'easy')),
  strokes jsonb check (strokes is null or jsonb_typeof(strokes) = 'array')
);

create table public.conversation_sessions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  rev bigint not null default 1,
  deleted_at timestamptz,
  scenario_id text not null,
  turns jsonb not null default '[]' check (jsonb_typeof(turns) = 'array'),
  completed_at timestamptz
);

create table public.media (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  rev bigint not null default 1,
  deleted_at timestamptz,
  title text not null,
  media_type text not null check (media_type in ('anime', 'tv', 'movie', 'manga', 'podcast', 'youtube', 'game', 'book', 'other')),
  part_label text,
  series_id uuid,
  artwork_url text,
  local_key text,
  transcript_format text check (transcript_format in ('srt', 'vtt', 'ass', 'txt', 'whisper')),
  status text not null default 'planned' check (status in ('planned', 'in_progress', 'done')),
  stats jsonb check (stats is null or jsonb_typeof(stats) = 'object')
);

create table public.media_segments (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  rev bigint not null default 1,
  deleted_at timestamptz,
  media_id uuid not null,
  idx integer not null check (idx >= 0),
  start_ms integer check (start_ms is null or start_ms >= 0),
  end_ms integer check (end_ms is null or end_ms >= 0),
  text text not null,
  tokens jsonb check (tokens is null or jsonb_typeof(tokens) = 'array'),
  speaker text
);

create table public.learning_goals (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  rev bigint not null default 1,
  deleted_at timestamptz,
  milestone_id text not null,
  status text not null default 'active' check (status in ('active', 'paused', 'achieved')),
  -- Calendar date (YYYY-MM-DD).
  target_date date
);

create index media_segments_media_idx on public.media_segments (user_id, media_id, idx);
create index review_events_item_idx on public.review_events (user_id, item_id, skill);

-- ---------------------------------------------------------------------------
-- Per-table security, pull index and triggers (identical for every table)
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
  sync_tables text[] := array[
    'user_preferences', 'user_vocabulary', 'review_schedule', 'review_events', 'lessons',
    'writing_entries', 'handwriting_attempts', 'conversation_sessions', 'media',
    'media_segments', 'learning_goals'];
begin
  foreach t in array sync_tables loop
    -- Cursor pulls: where user_id = uid and (updated_at, id) > cursor order by updated_at, id.
    execute format('create index %I on public.%I (user_id, updated_at, id)', t || '_pull_idx', t);

    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);

    execute format($p$create policy %I on public.%I for select to authenticated
      using ((select auth.uid()) = user_id)$p$, t || ': select own', t);
    execute format($p$create policy %I on public.%I for insert to authenticated
      with check ((select auth.uid()) = user_id)$p$, t || ': insert own', t);
    execute format($p$create policy %I on public.%I for update to authenticated
      using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)$p$, t || ': update own', t);
    execute format($p$create policy %I on public.%I for delete to authenticated
      using ((select auth.uid()) = user_id)$p$, t || ': delete own', t);

    execute format('create trigger sync_row_before_insert before insert on public.%I
      for each row execute function private.sync_row_before_insert()', t);
    execute format('create trigger sync_row_before_update before update on public.%I
      for each row execute function private.sync_row_before_update()', t);
  end loop;
end;
$$;

-- Append-only logs. Trigger names sort before sync_row_* so the content check
-- runs first (Postgres fires same-event triggers in name order).
create trigger append_only_before_update before update on public.review_events
  for each row execute function private.append_only_before_update();
create trigger append_only_before_update before update on public.handwriting_attempts
  for each row execute function private.append_only_before_update();

comment on table public.review_events is 'Append-only review log. Source of truth for scheduling; only deleted_at may be set after insert.';
comment on table public.handwriting_attempts is 'Append-only. Only deleted_at may be set after insert.';
comment on table public.review_schedule is 'Cache of FSRS state per (item, skill). Rebuildable by replaying review_events.';
