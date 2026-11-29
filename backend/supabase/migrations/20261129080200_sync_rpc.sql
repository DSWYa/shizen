-- SHIZEN: sync RPCs.
--
-- sync_push(p_table, p_rows) -> jsonb
--   SECURITY INVOKER: runs as the calling user, so RLS and the table triggers
--   apply exactly as for direct writes.
--
--   p_rows is a JSON array of full rows. Each row's `rev` (or an explicit
--   `base_rev`) is the last server revision the client saw (0 = never synced).
--   Client-supplied user_id, updated_at and rev are ignored.
--
--   For each row:
--     * no server row with that id   -> insert (rev becomes 1)
--     * server rev = base rev        -> update (rev + 1)
--     * otherwise                    -> conflict, nothing written
--   A row whose natural key (user_preferences: user; user_vocabulary: item;
--   review_schedule: item + skill) already exists under another id is a
--   'duplicate' conflict. Any other per-row failure (check constraint,
--   append-only violation, id owned by someone else) is reported in `errors`
--   and does not abort the other rows.
--
--   Returns:
--     {
--       "accepted":  [ <server row>, ... ],
--       "conflicts": [ { "id": uuid, "reason": "rev_mismatch" | "duplicate", "server": <server row> }, ... ],
--       "errors":    [ { "id": uuid | null, "code": sqlstate, "message": text }, ... ]
--     }
--
-- ping() -> jsonb : trivial query for the keep-alive workflow.

create function public.sync_push(p_table text, p_rows jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_rel regclass;
  v_row jsonb;
  v_id uuid;
  v_base bigint;
  v_server jsonb;
  v_result jsonb;
  v_cols text;
  v_rcols text;
  v_accepted jsonb := '[]'::jsonb;
  v_conflicts jsonb := '[]'::jsonb;
  v_errors jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    raise exception 'sync_push requires a signed-in user' using errcode = '28000';
  end if;
  if p_table is null or p_table <> all (array[
    'user_preferences', 'user_vocabulary', 'review_schedule', 'review_events', 'lessons',
    'writing_entries', 'handwriting_attempts', 'conversation_sessions', 'media',
    'media_segments', 'learning_goals']) then
    raise exception 'unknown sync table: %', p_table using errcode = '22023';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'p_rows must be a JSON array' using errcode = '22023';
  end if;
  if jsonb_array_length(p_rows) > 1000 then
    raise exception 'at most 1000 rows per call' using errcode = '22023';
  end if;

  v_rel := format('public.%I', p_table)::regclass;

  for v_row in select value from jsonb_array_elements(p_rows) loop
    v_id := null;
    v_server := null;
    v_result := null;
    begin
      if jsonb_typeof(v_row) <> 'object' or not (v_row ? 'id') then
        raise exception 'each row must be an object with an id' using errcode = '22023';
      end if;
      v_id := (v_row ->> 'id')::uuid;
      v_base := coalesce((v_row ->> 'base_rev')::bigint, (v_row ->> 'rev')::bigint, 0);

      execute format('select to_jsonb(t) from public.%I as t where t.id = $1', p_table)
        into v_server using v_id;

      if v_server is null then
        -- Insert: only the columns the client sent, minus server-owned ones,
        -- so column defaults still apply to anything omitted.
        select string_agg(quote_ident(a.attname), ', ' order by a.attnum),
               string_agg('r.' || quote_ident(a.attname), ', ' order by a.attnum)
          into v_cols, v_rcols
          from pg_catalog.pg_attribute a
         where a.attrelid = v_rel and a.attnum > 0 and not a.attisdropped
           and a.attname::text <> all (array['user_id', 'updated_at', 'rev'])
           and v_row ? a.attname::text;

        execute format(
          'insert into public.%1$I as t (%2$s) select %3$s from pg_catalog.jsonb_populate_record(null::public.%1$I, $1) as r returning to_jsonb(t)',
          p_table, v_cols, v_rcols)
          into v_result using v_row;
        v_accepted := v_accepted || jsonb_build_array(v_result);

      elsif (v_server ->> 'rev')::bigint = v_base then
        select string_agg(quote_ident(a.attname), ', ' order by a.attnum),
               string_agg('r.' || quote_ident(a.attname), ', ' order by a.attnum)
          into v_cols, v_rcols
          from pg_catalog.pg_attribute a
         where a.attrelid = v_rel and a.attnum > 0 and not a.attisdropped
           and a.attname::text <> all (array['id', 'user_id', 'created_at', 'updated_at', 'rev'])
           and v_row ? a.attname::text;

        if v_cols is null then
          raise exception 'row % has no writable columns', v_id using errcode = '22023';
        end if;

        execute format(
          'update public.%1$I as t set (%2$s) = (select %3$s from pg_catalog.jsonb_populate_record(null::public.%1$I, $1) as r) where t.id = $2 and t.rev = $3 returning to_jsonb(t)',
          p_table, v_cols, v_rcols)
          into v_result using v_row, v_id, v_base;

        if v_result is null then
          -- Lost a race with a concurrent writer: report the current row.
          execute format('select to_jsonb(t) from public.%I as t where t.id = $1', p_table)
            into v_server using v_id;
          v_conflicts := v_conflicts || jsonb_build_array(jsonb_build_object(
            'id', v_id, 'reason', 'rev_mismatch', 'server', v_server));
        else
          v_accepted := v_accepted || jsonb_build_array(v_result);
        end if;

      else
        v_conflicts := v_conflicts || jsonb_build_array(jsonb_build_object(
          'id', v_id, 'reason', 'rev_mismatch', 'server', v_server));
      end if;

    exception
      when unique_violation then
        v_server := null;
        if p_table = 'user_preferences' then
          select to_jsonb(t) into v_server from public.user_preferences t
           where t.user_id = v_uid limit 1;
        elsif p_table = 'user_vocabulary' then
          select to_jsonb(t) into v_server from public.user_vocabulary t
           where t.user_id = v_uid and t.item_id = v_row ->> 'item_id';
        elsif p_table = 'review_schedule' then
          select to_jsonb(t) into v_server from public.review_schedule t
           where t.user_id = v_uid and t.item_id = v_row ->> 'item_id' and t.skill = v_row ->> 'skill';
        end if;

        if v_server is not null and (v_server ->> 'id') is distinct from (v_row ->> 'id') then
          v_conflicts := v_conflicts || jsonb_build_array(jsonb_build_object(
            'id', v_row ->> 'id', 'reason', 'duplicate', 'server', v_server));
        else
          v_errors := v_errors || jsonb_build_array(jsonb_build_object(
            'id', v_row ->> 'id', 'code', sqlstate, 'message', sqlerrm));
        end if;
      when others then
        v_errors := v_errors || jsonb_build_array(jsonb_build_object(
          'id', case when jsonb_typeof(v_row) = 'object' then v_row ->> 'id' end,
          'code', sqlstate, 'message', sqlerrm));
    end;
  end loop;

  return jsonb_build_object('accepted', v_accepted, 'conflicts', v_conflicts, 'errors', v_errors);
end;
$$;

comment on function public.sync_push(text, jsonb) is
  'Push a batch of rows for one sync table with optimistic concurrency on rev. See migration header for the contract.';

revoke all on function public.sync_push(text, jsonb) from public, anon;
grant execute on function public.sync_push(text, jsonb) to authenticated;

create function public.ping()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object('ok', true, 'at', now());
$$;

comment on function public.ping() is 'Keep-alive probe used by .github/workflows/keepalive.yml. Reads no user data.';

revoke all on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;
