-- RLS isolation on every synced table, plus profiles.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Users A, B and C. C is used for the user_id override check.
select tests.create_user('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a@example.test');
select tests.create_user('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'b@example.test');
select tests.create_user('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'c@example.test');

-- ---------------------------------------------------------------------------
-- Structure: RLS on, four per-operation policies, all `to authenticated`.
-- ---------------------------------------------------------------------------
select ok(c.relrowsecurity, format('RLS is enabled on %s', t))
  from unnest(tests.sync_tables() || array['profiles']) as t
  join pg_class c on c.oid = format('public.%I', t)::regclass;

select is(
  (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = t),
  4::bigint, format('%s has one policy per operation', t))
  from unnest(tests.sync_tables()) as t;

select is(
  (select count(*) from pg_policies p
    where p.schemaname = 'public' and p.tablename = t and p.roles <> array['authenticated']::name[]),
  0::bigint, format('every policy on %s is granted to authenticated only', t))
  from unnest(tests.sync_tables() || array['profiles']) as t;

select is(
  (select count(*) from pg_policies p
    where p.schemaname = 'public' and p.tablename = t and p.cmd = 'ALL'),
  0::bigint, format('%s has no FOR ALL policy', t))
  from unnest(tests.sync_tables()) as t;

-- ---------------------------------------------------------------------------
-- Seed: A and B each insert one row in every table, as themselves.
-- ---------------------------------------------------------------------------
select tests.authenticate_as('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select is(tests.insert_row(t, tests.sample_row(t, tests.rid(t, 'A'))), 1::bigint,
  format('A can insert own row into %s', t))
  from unnest(tests.sync_tables()) as t;

select tests.authenticate_as('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
select is(tests.insert_row(t, tests.sample_row(t, tests.rid(t, 'B'))), 1::bigint,
  format('B can insert own row into %s', t))
  from unnest(tests.sync_tables()) as t;

-- ---------------------------------------------------------------------------
-- A cannot see, update or delete B's rows.
-- ---------------------------------------------------------------------------
select tests.authenticate_as('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

select is(tests.count_rows(t), 1::bigint, format('A sees only own rows in %s', t))
  from unnest(tests.sync_tables()) as t;

select ok(tests.row_visible(t, tests.rid(t, 'A')), format('A sees own row in %s', t))
  from unnest(tests.sync_tables()) as t;

select ok(not tests.row_visible(t, tests.rid(t, 'B')), format('A cannot select B''s row in %s', t))
  from unnest(tests.sync_tables()) as t;

select is(tests.tombstone(t, tests.rid(t, 'B')), 0::bigint, format('A cannot update B''s row in %s', t))
  from unnest(tests.sync_tables()) as t;

select is(tests.hard_delete(t, tests.rid(t, 'B')), 0::bigint, format('A cannot delete B''s row in %s', t))
  from unnest(tests.sync_tables()) as t;

-- A cannot move an own row to B.
select throws_ok(
  format('update public.%I set user_id = %L where id = %L', t,
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', tests.rid(t, 'A')),
  '42501', null, format('A cannot change user_id on %s', t))
  from unnest(tests.sync_tables()) as t;

-- A can tombstone and delete own rows (append-only tables allow tombstoning).
select is(tests.tombstone(t, tests.rid(t, 'A')), 1::bigint, format('A can tombstone own row in %s', t))
  from unnest(tests.sync_tables()) as t;

reset role;

-- B's rows are untouched.
select ok((tests.peek(t, tests.rid(t, 'B')) ->> 'deleted_at') is null, format('B''s row in %s was not modified', t))
  from unnest(tests.sync_tables()) as t;
select is(tests.peek(t, tests.rid(t, 'B')) ->> 'user_id', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  format('B''s row in %s still belongs to B', t))
  from unnest(tests.sync_tables()) as t;

select tests.authenticate_as('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select is(tests.hard_delete(t, tests.rid(t, 'A')), 1::bigint, format('A can delete own row in %s', t))
  from unnest(tests.sync_tables()) as t;

-- ---------------------------------------------------------------------------
-- Client-supplied user_id is overridden by auth.uid().
-- ---------------------------------------------------------------------------
select tests.authenticate_as('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
select is(
  tests.insert_row(t, tests.sample_row(t, tests.rid(t, 'C-spoof'), 'c')
    || jsonb_build_object('user_id', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'rev', 99,
                          'updated_at', '2000-01-01T00:00:00Z')),
  1::bigint, format('C''s insert into %s with a spoofed user_id succeeds', t))
  from unnest(tests.sync_tables()) as t;
reset role;

select is(tests.peek(t, tests.rid(t, 'C-spoof')) ->> 'user_id', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  format('server forced user_id to auth.uid() on %s', t))
  from unnest(tests.sync_tables()) as t;
select is((tests.peek(t, tests.rid(t, 'C-spoof')) ->> 'rev')::bigint, 1::bigint,
  format('server ignored client rev on %s', t))
  from unnest(tests.sync_tables()) as t;
select ok((tests.peek(t, tests.rid(t, 'C-spoof')) ->> 'updated_at')::timestamptz > '2020-01-01'::timestamptz,
  format('server ignored client updated_at on %s', t))
  from unnest(tests.sync_tables()) as t;

-- Server bumps rev and updated_at on update.
select tests.authenticate_as('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
select tests.tombstone('lessons', tests.rid('lessons', 'C-spoof'));
reset role;
select is((tests.peek('lessons', tests.rid('lessons', 'C-spoof')) ->> 'rev')::bigint, 2::bigint,
  'update increments rev');

-- ---------------------------------------------------------------------------
-- anon gets nothing.
-- ---------------------------------------------------------------------------
select tests.become_anon();
select throws_ok(format('select count(*) from public.%I', t), '42501', null,
  format('anon cannot select from %s', t))
  from unnest(tests.sync_tables() || array['profiles']) as t;
select throws_ok(
  format('insert into public.%I (id) values (%L)', t, gen_random_uuid()), '42501', null,
  format('anon cannot insert into %s', t))
  from unnest(tests.sync_tables()) as t;
select throws_ok($$select public.sync_push('lessons', '[]'::jsonb)$$, '42501', null,
  'anon cannot call sync_push');
select lives_ok($$select public.ping()$$, 'anon can call ping');
reset role;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
select is((select count(*) from public.profiles where id in (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc')), 3::bigint, 'a profile is created for each new auth user');
select is((select display_name from public.profiles where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  'a', 'display_name defaults to the email local part');

select tests.authenticate_as('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select is((select count(*) from public.profiles), 1::bigint, 'A sees only own profile');
select is(tests.rename_profile('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'hacked'), 0::bigint,
  'A cannot update B''s profile');
select is(tests.rename_profile('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Ayu'), 1::bigint,
  'A can update own display_name');
select throws_ok(
  $$insert into public.profiles (id, display_name) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'x')$$,
  '42501', null, 'A cannot insert profiles');
reset role;

select * from finish();
rollback;
