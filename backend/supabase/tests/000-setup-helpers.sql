-- Test helpers shared by the other test files. pg_prove runs files in name
-- order, so this one runs first. It is intentionally NOT wrapped in a
-- transaction: the helpers must outlive it. They only exist in the local /
-- CI test database (a `tests` schema), never in a migration.

create extension if not exists pgtap with schema extensions;

create schema if not exists tests;
grant usage on schema tests to anon, authenticated;

create or replace function tests.sync_tables()
returns text[] language sql immutable as $$
  select array[
    'user_preferences', 'user_vocabulary', 'review_schedule', 'review_events', 'lessons',
    'writing_entries', 'handwriting_attempts', 'conversation_sessions', 'media',
    'media_segments', 'learning_goals']::text[];
$$;

-- Deterministic uuid per (table, tag) so tests can refer to rows by name.
create or replace function tests.rid(tbl text, tag text)
returns uuid language sql immutable as $$
  select md5(tbl || ':' || tag)::uuid;
$$;

-- Creates an auth user (the profiles trigger fires) and returns its id.
create or replace function tests.create_user(uid uuid, email text)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  insert into auth.users (id, email, aud, role, raw_user_meta_data, created_at, updated_at)
  values (uid, email, 'authenticated', 'authenticated', '{}'::jsonb, now(), now());
  return uid;
end;
$$;

create or replace function tests.authenticate_as(uid uuid)
returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', uid::text, 'role', 'authenticated')::text, true);
end;
$$;

create or replace function tests.become_anon()
returns void language plpgsql as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
end;
$$;

-- A minimal valid row for each table. `variant` changes natural-key columns.
create or replace function tests.sample_row(tbl text, id uuid, variant text default 'a')
returns jsonb language plpgsql immutable as $$
declare
  base jsonb := jsonb_build_object('id', id);
begin
  return base || case tbl
    when 'user_preferences' then jsonb_build_object(
      'daily_mode', 'normal', 'interests', jsonb_build_array('anime'), 'immersion_level', 0.2,
      'show_romaji', false, 'desired_retention', 0.9)
    when 'user_vocabulary' then jsonb_build_object(
      'item_id', 'v:taberu-' || variant, 'status', 'learning', 'media_encounters', 0)
    when 'review_schedule' then jsonb_build_object(
      'item_id', 'v:taberu-' || variant, 'skill', 'reading',
      'memory', jsonb_build_object('due', '2026-12-01T00:00:00.000Z', 'stability', 1, 'difficulty', 5,
        'elapsed_days', 0, 'scheduled_days', 1, 'reps', 1, 'lapses', 0, 'state', 'learning',
        'last_review', null),
      'successful_recalls', 0, 'suspended', false)
    when 'review_events' then jsonb_build_object(
      'item_id', 'v:taberu', 'skill', 'reading', 'grade', 'good',
      'reviewed_at', '2026-11-29T10:00:00.000Z', 'exercise_type', 'meaning_recall',
      'errors', jsonb_build_array(), 'hinted', false)
    when 'lessons' then jsonb_build_object(
      'mode', 'normal', 'started_at', '2026-11-29T10:00:00.000Z',
      'summary', jsonb_build_object('newItems', jsonb_build_array(), 'reviewedItems', jsonb_build_array()))
    when 'writing_entries' then jsonb_build_object(
      'kind', 'journal', 'original', '今日はラーメンを食べた。', 'corrections', jsonb_build_array(),
      'item_ids', jsonb_build_array('v:taberu'))
    when 'handwriting_attempts' then jsonb_build_object(
      'kana_id', 'kana:ぬ', 'prompt', 'nu', 'self_grade', 'good')
    when 'conversation_sessions' then jsonb_build_object(
      'scenario_id', 'sc:ramen-shop', 'turns', jsonb_build_array())
    when 'media' then jsonb_build_object(
      'title', 'Test show', 'media_type', 'anime', 'status', 'planned')
    when 'media_segments' then jsonb_build_object(
      'media_id', tests.rid('media', 'parent'), 'idx', 0, 'text', 'いらっしゃいませ')
    when 'learning_goals' then jsonb_build_object(
      'milestone_id', 'm:order-food', 'status', 'active')
    else null
  end;
end;
$$;

-- Plain INSERT of exactly the keys in `j` (including user_id if present).
-- SECURITY INVOKER, so RLS and triggers apply to the current role.
create or replace function tests.insert_row(tbl text, j jsonb)
returns bigint language plpgsql as $$
declare
  cols text;
  rcols text;
  n bigint;
begin
  select string_agg(quote_ident(k), ', '), string_agg('r.' || quote_ident(k), ', ')
    into cols, rcols from jsonb_object_keys(j) as k;
  execute format('insert into public.%1$I (%2$s) select %3$s from jsonb_populate_record(null::public.%1$I, $1) as r',
    tbl, cols, rcols) using j;
  get diagnostics n = row_count;
  return n;
end;
$$;

create or replace function tests.count_rows(tbl text)
returns bigint language plpgsql as $$
declare n bigint;
begin
  execute format('select count(*) from public.%I', tbl) into n;
  return n;
end;
$$;

create or replace function tests.row_visible(tbl text, rid uuid)
returns boolean language plpgsql as $$
declare found boolean;
begin
  execute format('select exists (select 1 from public.%I where id = $1)', tbl) into found using rid;
  return found;
end;
$$;

-- Tombstone a row; returns the number of rows affected (0 when hidden by RLS).
create or replace function tests.tombstone(tbl text, rid uuid)
returns bigint language plpgsql as $$
declare n bigint;
begin
  execute format('update public.%I set deleted_at = now() where id = $1', tbl) using rid;
  get diagnostics n = row_count;
  return n;
end;
$$;

create or replace function tests.hard_delete(tbl text, rid uuid)
returns bigint language plpgsql as $$
declare n bigint;
begin
  execute format('delete from public.%I where id = $1', tbl) using rid;
  get diagnostics n = row_count;
  return n;
end;
$$;

create or replace function tests.rename_profile(uid uuid, name text)
returns bigint language plpgsql as $$
declare n bigint;
begin
  update public.profiles set display_name = name where id = uid;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Read a row bypassing RLS (security definer, owned by postgres) for assertions.
create or replace function tests.peek(tbl text, rid uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare j jsonb;
begin
  execute format('select to_jsonb(t) from public.%I t where t.id = $1', tbl) into j using rid;
  return j;
end;
$$;

grant execute on all functions in schema tests to anon, authenticated;

select plan(1);
select pass('test helpers installed');
select * from finish();
