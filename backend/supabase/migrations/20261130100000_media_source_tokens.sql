-- The tokenizer's morphemes for each imported media line, so the app can
-- re-link lines to vocabulary when the curriculum grows. Additive and nullable;
-- existing RLS policies cover the new column.
alter table public.media_segments add column if not exists source_tokens jsonb
  check (source_tokens is null or jsonb_typeof(source_tokens) = 'array');
