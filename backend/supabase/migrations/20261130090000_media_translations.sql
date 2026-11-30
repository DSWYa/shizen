-- Line translations for imported media: the English subtitle line that plays
-- with each Japanese line, from subtitles in the learner's own release.
-- Additive and nullable; RLS policies on both tables already cover new columns.
alter table public.media_segments add column if not exists translation text;
alter table public.media add column if not exists translation_source text;
