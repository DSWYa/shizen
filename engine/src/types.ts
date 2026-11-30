/**
 * SHIZEN shared data contracts.
 *
 * This file is the single source of truth for data shapes shared between the
 * engine, the frontend, local storage (IndexedDB) and Supabase. Changes here
 * are architecture changes: coordinate through the lead before editing.
 *
 * Conventions
 * - Content ids (curriculum data shipped in /content) are stable, human-readable
 *   strings with a type prefix: "v:" vocabulary, "g:" grammar, "k:" kanji,
 *   "kana:" kana, "s:" sentence, "sc:" scenario, "m:" milestone, "l:" lesson.
 *   Never renumber or reuse an id once published.
 * - User-owned rows use client-generated UUIDs (crypto.randomUUID()) so they
 *   can be created offline.
 * - Timestamps are ISO-8601 strings in UTC.
 */

// ---------------------------------------------------------------------------
// Shared vocabulary of enums
// ---------------------------------------------------------------------------

/** Independently tracked skills. Recognition never implies production. */
export const SKILLS = [
  'reading', //            understand it when reading (script-aware, see ScriptStage)
  'listening', //          understand it when heard
  'recall', //             retrieve meaning <-> form from memory (no cues)
  'written_production', // produce it in writing (typed/IME) in a new sentence
  'spoken_production', //  produce it aloud
  'grammar_application', // apply the pattern correctly in a new context
  'handwriting', //        write it by hand from memory (kana, later kanji)
] as const;
export type Skill = (typeof SKILLS)[number];

/** What the learner is aiming to do with an item. */
export type UsageIntent = 'active' | 'passive' | 'recognition';

/** Register / style labels. An item may carry several. */
export type Register =
  | 'neutral'
  | 'casual'
  | 'polite'
  | 'honorific'
  | 'humble'
  | 'rough'
  | 'archaic'
  | 'stylized'
  | 'anime'
  | 'service' // fixed phrases used by staff (いらっしゃいませ)
  | 'written';

/** Where a sentence came from. Must always be shown to the learner. */
export type Provenance =
  | 'authentic' //  verbatim from a real media source (requires sourceRef)
  | 'human' //      written by a human author/teacher for SHIZEN
  | 'generated'; // produced by an AI or template; never presented as a quote

/**
 * How the learner sees a vocabulary item's written form.
 * Derived from successful independent reading recalls (tunable thresholds in
 * engine/src/learning/progression.ts):
 *   0-2 -> 'kana', 3-4 -> 'kana_kanji', 5-7 -> 'furigana', 8+ -> 'kanji'
 */
export type ScriptStage = 'kana' | 'kana_kanji' | 'furigana' | 'kanji';

export type MediaType =
  | 'anime'
  | 'tv'
  | 'movie'
  | 'manga'
  | 'podcast'
  | 'youtube'
  | 'game'
  | 'book'
  | 'other';

export type DailyMode = 'low_energy' | 'normal' | 'deep_dive';

// ---------------------------------------------------------------------------
// Curriculum content (static JSON in /content, versioned in git, read-only)
// ---------------------------------------------------------------------------

export interface VocabularyItem {
  id: string; //               "v:taberu"
  /** Primary written form as natives normally write it (may be kana-only). */
  written: string; //          "食べる"
  reading: string; //          "たべる" (hiragana; katakana words keep katakana)
  meanings: string[]; //       ["to eat"]
  pos: string; //              "verb-ichidan", "noun", "expression", ...
  milestones: string[]; //     ["m:order-food"]
  topics: string[]; //         ["food", "daily-life"]
  intent: UsageIntent;
  registers: Register[];
  /** 0-1 scores feeding the priority heuristic (engine/src/learning/priority.ts). */
  priority: {
    spokenFrequency: number;
    usefulness: number;
    personalInterest: number;
  };
  /** When you'd realistically hear / say it. Short, concrete. */
  hearWhen?: string;
  sayWhen?: string;
  notes?: string;
  /** Kanji characters appearing in `written`, as ids ("k:食"). */
  kanji: string[];
  /** Alternate acceptable written forms for answer checking. */
  alternates?: string[];
  /** Data source attribution key, see /content/SOURCES.md. */
  source?: string;
}

export interface GrammarPoint {
  id: string; //           "g:te-iru"
  pattern: string; //      "Vて いる"
  title: string; //        "Ongoing action / state"
  explanation: string; //  short markdown, English
  /** Natural spoken variants and what they contract from. */
  variants?: { form: string; from?: string; register: Register[]; note?: string }[];
  milestones: string[];
  prerequisites: string[]; // grammar ids
  registers: Register[];
}

export interface KanjiInfo {
  id: string; //       "k:生"
  char: string;
  meanings: string[];
  onyomi: string[];
  kunyomi: string[];
  strokeCount?: number;
}

export interface KanaInfo {
  id: string; //        "kana:ぬ"
  char: string;
  romaji: string; //    "nu"
  script: 'hiragana' | 'katakana';
  /** Characters commonly confused with this one (for distractor-free hints). */
  confusables?: string[];
}

/** A token inside a sentence, linked to content where known. */
export interface SentenceToken {
  surface: string;
  reading?: string;
  vocabId?: string;
  grammarIds?: string[];
  /** Dictionary meaning for media words (JMdict via the media tool). Never on curriculum sentences. */
  gloss?: TokenGloss;
}

/**
 * A short JMdict entry attached to a media word: headword, its reading and up
 * to three meanings. JMdict is (c) EDRDG, CC BY-SA 4.0; wherever a gloss is
 * shown the app credits it (see DICTIONARY_CREDIT in the media feature).
 */
export interface TokenGloss {
  id: string;
  w: string;
  r: string;
  m: string[];
}

export interface Sentence {
  id: string; //            "s:..." for content; uuid for user/media sentences
  ja: string;
  en: string;
  tokens: SentenceToken[];
  provenance: Provenance;
  /** Required when provenance === 'authentic'. */
  sourceRef?: { mediaId: string; segmentId?: string; label: string };
  registers: Register[];
  vocabIds: string[];
  grammarIds: string[];
}

export interface CanDo {
  id: string; //            "m:introduce-self/cd1"
  statement: string; //     "I can say my name and where I'm from."
  /** How the app measures it: which items must reach which skill level. */
  evidence: { itemId: string; skill: Skill; minStability?: number }[];
}

export interface Milestone {
  id: string; //            "m:introduce-self"
  order: number;
  title: string;
  summary: string;
  canDos: CanDo[];
  grammarIds: string[];
  vocabIds: string[];
  scenarioIds: string[];
}

/** A conversation scenario. Turns accept multiple valid responses. */
export interface Scenario {
  id: string; //            "sc:ramen-shop"
  title: string;
  milestones: string[];
  setting: string;
  turns: {
    speaker: 'partner' | 'learner';
    /** For partner turns: what they say. For learner turns: the goal in English. */
    ja?: string;
    en: string;
    accepted?: { ja: string; note?: string; registers: Register[] }[];
  }[];
}

// ---------------------------------------------------------------------------
// User-owned data (IndexedDB + Supabase, synced). All rows extend SyncRow.
// ---------------------------------------------------------------------------

export interface SyncRow {
  id: string; //          uuid
  user_id: string; //     auth.uid(); set server-side, never trusted from client
  created_at: string;
  updated_at: string; //  server-assigned on write (client value is advisory)
  /** Monotonic per-row revision for optimistic concurrency. Server increments. */
  rev: number;
  /** Tombstone. Rows are soft-deleted so deletions sync. */
  deleted_at: string | null;
}

/** FSRS memory state for one (item, skill) pair. Mirrors ts-fsrs Card fields. */
export interface MemoryState {
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  state: 'new' | 'learning' | 'review' | 'relearning';
  last_review: string | null;
  /** FSRS-7 extras (optional; exact values restored by event replay). */
  stability_fast?: number;
  learning_step?: number;
}

/** One row per (item, skill). Mutable; rebuildable from review_events. */
export interface ReviewScheduleRow extends SyncRow {
  item_id: string; //     content id ("v:taberu", "kana:ぬ", "g:te-iru")
  skill: Skill;
  memory: MemoryState;
  /** Successful independent recalls; drives ScriptStage for reading. */
  successful_recalls: number;
  suspended: boolean;
}

/** Learner's relationship with a vocabulary item (one row per item). */
export interface UserVocabularyRow extends SyncRow {
  item_id: string;
  status: 'unseen' | 'introduced' | 'learning' | 'known' | 'ignored';
  intent_override: UsageIntent | null;
  first_seen_at: string | null;
  /** Media encounters count (feeds priority heuristic). */
  media_encounters: number;
  notes: string | null;
}

export type Grade = 'again' | 'hard' | 'good' | 'easy';

/** Append-only. Never updated except tombstoning. Source of truth for scheduling. */
export interface ReviewEventRow extends SyncRow {
  item_id: string;
  skill: Skill;
  grade: Grade;
  reviewed_at: string;
  /** Exercise that produced this event. */
  exercise_type: ExerciseType;
  sentence_id: string | null;
  /** Error categories detected (empty when correct). */
  errors: ErrorCategory[];
  duration_ms: number | null;
  lesson_id: string | null;
  /** True when the learner used a hint; hinted answers never count as independent recall. */
  hinted: boolean;
}

export type ErrorCategory =
  | 'typo'
  | 'vocabulary'
  | 'particle'
  | 'conjugation'
  | 'grammar'
  | 'unnatural'
  | 'register'
  | 'kana_shape'
  | 'kanji_reading';

export type ExerciseType =
  | 'listen_comprehend'
  | 'read_comprehend'
  | 'meaning_recall'
  | 'form_recall'
  | 'cloze_produce'
  | 'translate_en_ja'
  | 'sentence_build'
  | 'free_production'
  | 'shadowing'
  | 'speak_response'
  | 'kana_handwriting'
  | 'kanji_reading'
  | 'conversation_turn';

/** A completed or in-progress lesson. */
export interface LessonRow extends SyncRow {
  mode: DailyMode;
  lesson_template_id: string | null; // content lesson id or null if generated
  started_at: string;
  completed_at: string | null;
  summary: { newItems: string[]; reviewedItems: string[]; mediaSegmentId?: string };
}

/** Learner production: answers, journal entries, sentences. Keeps original + corrected. */
export interface WritingEntryRow extends SyncRow {
  kind: 'journal' | 'exercise' | 'sentence';
  prompt: string | null;
  original: string;
  corrected: string | null;
  corrections: { span: [number, number]; category: ErrorCategory; note: string }[];
  item_ids: string[];
  /** Who produced the correction. 'self' = learner self-check. */
  corrected_by: 'self' | 'rule' | 'claude' | 'human' | null;
}

export interface HandwritingAttemptRow extends SyncRow {
  kana_id: string; //     "kana:ぬ"
  prompt: string; //      "nu"
  /** Self-assessment; automatic scoring only when reliable. */
  self_grade: Grade;
  /** Optional compressed stroke data for later review (no images). */
  strokes: number[][][] | null;
}

export interface ConversationSessionRow extends SyncRow {
  scenario_id: string;
  turns: { speaker: 'partner' | 'learner'; text: string; ok: boolean | null; note?: string }[];
  completed_at: string | null;
}

export interface MediaRow extends SyncRow {
  title: string;
  media_type: MediaType;
  /** Episode / chapter label, e.g. "S1E3" or "Ch. 12". */
  part_label: string | null;
  series_id: string | null; // groups episodes: another MediaRow id
  artwork_url: string | null; // remote URL or null; local art stays local
  /** Local-only file handle reference key (never a path synced to server). */
  local_key: string | null;
  transcript_format: 'srt' | 'vtt' | 'ass' | 'txt' | 'whisper' | null;
  /** Where line translations came from, e.g. "English subtitles in your release (Dialogue@L.Y)". */
  translation_source?: string | null;
  status: 'planned' | 'in_progress' | 'done';
  stats: MediaStats | null;
}

export interface MediaStats {
  segmentCount: number;
  uniqueVocab: number;
  /** Estimated token coverage by known vocabulary, 0-1. ESTIMATE, not comprehension. */
  estimatedCoverage: number;
  newVocabCandidates: string[];
  difficulty: number; // 0-1 heuristic
  computedAt: string;
}

/** One subtitle line / transcript chunk. */
export interface MediaSegmentRow extends SyncRow {
  media_id: string;
  idx: number;
  start_ms: number | null;
  end_ms: number | null;
  text: string;
  tokens: SentenceToken[] | null;
  speaker: string | null;
  /**
   * English line from subtitles that came with the learner's release, matched by
   * time. Adapted subtitling, not a literal gloss; MediaRow.translation_source
   * says where it came from. Absent on rows imported before translations existed.
   */
  translation?: string | null;
  /**
   * The tokenizer's (SudachiPy) morphemes for `text`, kept so `tokens` can be
   * re-linked in the browser whenever the curriculum grows. Absent for plain
   * subtitle imports and rows imported before this existed.
   */
  source_tokens?: SourceToken[] | null;
}

/** One morpheme from the local tokenizer (scripts/media). Mirrors media BundleToken. */
export interface SourceToken {
  surface: string;
  reading?: string;
  lemma?: string;
  lemma_reading?: string;
  pos?: string;
  gloss?: TokenGloss;
}

export interface UserPreferencesRow extends SyncRow {
  daily_mode: DailyMode;
  interests: string[];
  immersion_level: number; // 0 (English UI) .. 1 (mostly Japanese)
  show_romaji: boolean;
  /** Tunable heuristics; defaults live in the engine. */
  priority_weights: PriorityWeights | null;
  script_thresholds: { kanaKanji: number; furigana: number; kanji: number } | null;
  desired_retention: number; // FSRS, default 0.9
}

export interface PriorityWeights {
  spokenFrequency: number; // 0.30
  usefulness: number; //      0.30
  personalInterest: number; //0.20
  lessonRelevance: number; // 0.10
  mediaExposure: number; //   0.10
}

export interface LearningGoalRow extends SyncRow {
  milestone_id: string;
  status: 'active' | 'paused' | 'achieved';
  target_date: string | null;
}

/** Names of synced tables (Supabase table name === IndexedDB store name). */
export const SYNC_TABLES = [
  'user_preferences',
  'user_vocabulary',
  'review_schedule',
  'review_events',
  'lessons',
  'writing_entries',
  'handwriting_attempts',
  'conversation_sessions',
  'media',
  'media_segments',
  'learning_goals',
] as const;
export type SyncTable = (typeof SYNC_TABLES)[number];

// ---------------------------------------------------------------------------
// Engine <-> UI exercise contract
// ---------------------------------------------------------------------------

/** A unit of work chosen by the scheduler (engine/src/reviews). */
export interface StudyTask {
  itemId: string;
  skill: Skill;
  reason: 'due' | 'new' | 'weakness' | 'lesson';
  /** Higher = more urgent. */
  priority: number;
}

/** A concrete exercise built for a task (engine/src/exercises). Rendered by the UI. */
export interface Exercise {
  id: string; //              deterministic: `${type}:${itemId}:${skill}:${sentenceId ?? ''}`
  type: ExerciseType;
  itemId: string;
  skill: Skill;
  /** Instruction for the learner, English (immersion may substitute Japanese). */
  instruction: string;
  /** What is shown. `ja` may contain the cloze gap marker "＿＿". */
  prompt: { ja?: string; en?: string; audioText?: string; romaji?: string };
  sentence: Sentence | null;
  /** Expected answers (any is correct). Empty for self-graded exercises. */
  answers: string[];
  /** How the answer is judged. */
  grading: 'auto' | 'self' | 'auto_then_self';
  /** Script stage to display the target item in. */
  scriptStage: ScriptStage;
  hint?: string;
}

/** Result of checking a learner answer (engine/src/exercises/check.ts). */
export interface AnswerCheck {
  correct: boolean;
  /** Suggested grade; the learner may override in self-graded flows. */
  suggestedGrade: Grade;
  errors: { category: ErrorCategory; span?: [number, number]; note: string }[];
  /** Normalized form of the matched accepted answer, if any. */
  matched?: string;
}
