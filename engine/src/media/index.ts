/** Media & immersion: subtitle parsing, lexicon linking, coverage estimates, clip selection. */
export * from './types';
export { prepareInput, decodeEntities, stripMarkupTags, stripBraceOverrides, stripRuby, cleanCueText, dialogueText, hasWordChars } from './normalize';
export type { CleanedCue } from './normalize';
export { parseTimestamp, formatTimestamp } from './time';
export { parseSrt } from './parse-srt';
export { parseVtt } from './parse-vtt';
export { parseAss, stripAssText } from './parse-ass';
export { parseText, splitSentences } from './parse-text';
export { parseSubtitles, detectFormat } from './parse';
export { inflect, inflectionClass } from './inflect';
export type { InflectedForm, InflectionClass } from './inflect';
export { buildLinker, linkText, kataToHira, isWordToken, isSfxSurface } from './link';
export type { Linker } from './link';
export {
  FUNCTION_WORDS, isDialogueSegment, tokenRole, coverageBreakdown, estimatedCoverage, uniqueVocab,
  newVocabCandidates, speechRate, difficulty, computeMediaStats,
} from './coverage';
export type { CoverageBreakdown, TokenRole } from './coverage';
export { selectClips, findWordLines, DEFAULT_CLIP_OPTIONS } from './clips';
export type { WordLine } from './clips';
export type { ClipCandidate, ClipOptions } from './clips';
export { parseBundle, importBundleSegments, buildLemmaIndex, createSegmentLinker, lexiconFingerprint, LINKER_VERSION, BUNDLE_KIND, BUNDLE_VERSION } from './bundle';
export type { MediaBundle, BundleSegment, BundleToken, BundleParse, BundleImport, SegmentLinker } from './bundle';
