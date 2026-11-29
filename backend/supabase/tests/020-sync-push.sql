-- sync_push contract, rev conflicts and append-only enforcement.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

select tests.create_user('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a@example.test');
select tests.create_user('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'b@example.test');

-- Results table (inside the test transaction, rolled back at the end).
create table tests.r (name text primary key, res jsonb);
grant all on tests.r to authenticated, anon;

select tests.authenticate_as('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

-- ---------------------------------------------------------------------------
-- Insert path
-- ---------------------------------------------------------------------------
insert into tests.r values ('insert', public.sync_push('user_vocabulary', jsonb_build_array(
  tests.sample_row('user_vocabulary', tests.rid('user_vocabulary', 'v1'))
    || jsonb_build_object('rev', 0, 'user_id', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'base_rev', null))));

select is(jsonb_array_length((select res -> 'accepted' from tests.r where name = 'insert')), 1, 'new row is accepted');
select is(jsonb_array_length((select res -> 'conflicts' from tests.r where name = 'insert')), 0, 'no conflicts on insert');
select is((select res -> 'accepted' -> 0 ->> 'rev' from tests.r where name = 'insert'), '1', 'inserted row gets rev 1');
select is((select res -> 'accepted' -> 0 ->> 'user_id' from tests.r where name = 'insert'),
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'sync_push ignores client user_id');
select ok((select (res -> 'accepted' -> 0) ? 'updated_at' from tests.r where name = 'insert'), 'accepted row carries updated_at');

-- ---------------------------------------------------------------------------
-- Update with matching base rev
-- ---------------------------------------------------------------------------
insert into tests.r values ('update', public.sync_push('user_vocabulary', jsonb_build_array(
  tests.sample_row('user_vocabulary', tests.rid('user_vocabulary', 'v1'))
    || jsonb_build_object('rev', 1, 'status', 'known'))));

select is((select res -> 'accepted' -> 0 ->> 'rev' from tests.r where name = 'update'), '2', 'matching base rev updates and bumps rev');
select is((select res -> 'accepted' -> 0 ->> 'status' from tests.r where name = 'update'), 'known', 'update is applied');

-- ---------------------------------------------------------------------------
-- Stale base rev -> conflict, nothing written
-- ---------------------------------------------------------------------------
insert into tests.r values ('stale', public.sync_push('user_vocabulary', jsonb_build_array(
  tests.sample_row('user_vocabulary', tests.rid('user_vocabulary', 'v1'))
    || jsonb_build_object('rev', 1, 'status', 'ignored'))));

select is(jsonb_array_length((select res -> 'accepted' from tests.r where name = 'stale')), 0, 'stale row is not accepted');
select is((select res -> 'conflicts' -> 0 ->> 'reason' from tests.r where name = 'stale'), 'rev_mismatch', 'stale row is a rev_mismatch conflict');
select is((select res -> 'conflicts' -> 0 -> 'server' ->> 'rev' from tests.r where name = 'stale'), '2', 'conflict returns the server row');
select is((select res -> 'conflicts' -> 0 -> 'server' ->> 'status' from tests.r where name = 'stale'), 'known', 'server row is unchanged');

-- Base rev 0 for an id the server already has is also a conflict.
insert into tests.r values ('recreate', public.sync_push('user_vocabulary', jsonb_build_array(
  tests.sample_row('user_vocabulary', tests.rid('user_vocabulary', 'v1')) || jsonb_build_object('rev', 0))));
select is((select res -> 'conflicts' -> 0 ->> 'reason' from tests.r where name = 'recreate'), 'rev_mismatch',
  'base rev 0 on an existing row conflicts');

-- ---------------------------------------------------------------------------
-- Natural-key duplicate under a different id
-- ---------------------------------------------------------------------------
insert into tests.r values ('dup', public.sync_push('user_vocabulary', jsonb_build_array(
  tests.sample_row('user_vocabulary', tests.rid('user_vocabulary', 'v1-other-device')) || jsonb_build_object('rev', 0))));
select is((select res -> 'conflicts' -> 0 ->> 'reason' from tests.r where name = 'dup'), 'duplicate',
  'same (user, item) under a new id is a duplicate conflict');
select is((select res -> 'conflicts' -> 0 -> 'server' ->> 'id' from tests.r where name = 'dup'),
  tests.rid('user_vocabulary', 'v1')::text, 'duplicate conflict returns the existing server row');

insert into tests.r values ('prefs1', public.sync_push('user_preferences', jsonb_build_array(
  tests.sample_row('user_preferences', tests.rid('user_preferences', 'p1')))));
insert into tests.r values ('prefs2', public.sync_push('user_preferences', jsonb_build_array(
  tests.sample_row('user_preferences', tests.rid('user_preferences', 'p2')))));
select is((select res -> 'conflicts' -> 0 ->> 'reason' from tests.r where name = 'prefs2'), 'duplicate',
  'a second user_preferences row is a duplicate conflict');

-- ---------------------------------------------------------------------------
-- Per-row errors do not abort the batch
-- ---------------------------------------------------------------------------
insert into tests.r values ('mixed', public.sync_push('lessons', jsonb_build_array(
  tests.sample_row('lessons', tests.rid('lessons', 'ok1')),
  tests.sample_row('lessons', tests.rid('lessons', 'bad')) || jsonb_build_object('mode', 'turbo'),
  jsonb_build_object('no_id', true),
  tests.sample_row('lessons', tests.rid('lessons', 'ok2')))));
select is(jsonb_array_length((select res -> 'accepted' from tests.r where name = 'mixed')), 2, 'valid rows in a mixed batch are accepted');
select is(jsonb_array_length((select res -> 'errors' from tests.r where name = 'mixed')), 2, 'invalid rows are reported as errors');
select is((select res -> 'errors' -> 0 ->> 'code' from tests.r where name = 'mixed'), '23514', 'check violation is reported with its sqlstate');

select throws_ok($$select public.sync_push('auth.users', '[]'::jsonb)$$, '22023', null, 'non-whitelisted table is rejected');
select throws_ok($$select public.sync_push('profiles', '[]'::jsonb)$$, '22023', null, 'profiles is not pushable');
select throws_ok($$select public.sync_push('lessons', '{}'::jsonb)$$, '22023', null, 'p_rows must be an array');

-- ---------------------------------------------------------------------------
-- Cross-user: B cannot overwrite A's row through sync_push
-- ---------------------------------------------------------------------------
select tests.authenticate_as('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
insert into tests.r values ('steal', public.sync_push('lessons', jsonb_build_array(
  tests.sample_row('lessons', tests.rid('lessons', 'ok1')) || jsonb_build_object('rev', 1, 'mode', 'deep_dive'))));
select is(jsonb_array_length((select res -> 'accepted' from tests.r where name = 'steal')), 0, 'B cannot write A''s row id');
select is((select res -> 'errors' -> 0 ->> 'code' from tests.r where name = 'steal'), '23505', 'B gets an error, not A''s row');
select ok((select res -> 'errors' -> 0 -> 'server' from tests.r where name = 'steal') is null, 'no server data leaks to B');
reset role;
select is(tests.peek('lessons', tests.rid('lessons', 'ok1')) ->> 'mode', 'normal', 'A''s row is unchanged');
select is(tests.peek('lessons', tests.rid('lessons', 'ok1')) ->> 'user_id', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'A still owns the row');

-- ---------------------------------------------------------------------------
-- Append-only: review_events and handwriting_attempts
-- ---------------------------------------------------------------------------
select tests.authenticate_as('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select tests.insert_row(t, tests.sample_row(t, tests.rid(t, 'log')))
  from unnest(array['review_events', 'handwriting_attempts']) as t;

select throws_ok(format('update public.review_events set grade = %L where id = %L', 'again', tests.rid('review_events', 'log')),
  '42501', null, 'review_events: changing grade is forbidden');
select throws_ok(format('update public.review_events set reviewed_at = now() where id = %L', tests.rid('review_events', 'log')),
  '42501', null, 'review_events: changing reviewed_at is forbidden');
select throws_ok(format('update public.handwriting_attempts set self_grade = %L where id = %L', 'easy', tests.rid('handwriting_attempts', 'log')),
  '42501', null, 'handwriting_attempts: changing self_grade is forbidden');

insert into tests.r values ('ae-edit', public.sync_push('review_events', jsonb_build_array(
  tests.sample_row('review_events', tests.rid('review_events', 'log')) || jsonb_build_object('rev', 1, 'grade', 'easy'))));
select is((select res -> 'errors' -> 0 ->> 'code' from tests.r where name = 'ae-edit'), '42501', 'sync_push reports an append-only violation as an error');

insert into tests.r values ('ae-same', public.sync_push('review_events', jsonb_build_array(
  tests.sample_row('review_events', tests.rid('review_events', 'log')) || jsonb_build_object('rev', 1))));
select is(jsonb_array_length((select res -> 'accepted' from tests.r where name = 'ae-same')), 1, 're-sending identical append-only content is accepted');

select is(tests.tombstone(t, tests.rid(t, 'log')), 1::bigint, format('%s: setting deleted_at is allowed', t))
  from unnest(array['review_events', 'handwriting_attempts']) as t;
select throws_ok(format('update public.%I set deleted_at = null where id = %L', t, tests.rid(t, 'log')),
  '42501', null, format('%s: a tombstone cannot be removed', t))
  from unnest(array['review_events', 'handwriting_attempts']) as t;

-- Mutable tables are not append-only.
select lives_ok(format('update public.lessons set mode = %L where id = %L', 'deep_dive', tests.rid('lessons', 'ok1')),
  'mutable tables accept content updates');
reset role;

select * from finish();
rollback;
