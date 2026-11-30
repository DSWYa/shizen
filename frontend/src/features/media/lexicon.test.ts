import { describe, expect, it } from 'vitest';
import { loadLexicon, setLexiconForTests } from './lexicon';

describe('loadLexicon', () => {
  it('loads the bundled curriculum vocabulary (not an empty glob)', async () => {
    setLexiconForTests(null);
    const lex = await loadLexicon();
    expect(lex.length).toBeGreaterThan(200);
    expect(lex.find((e) => e.id === 'v:irasshaimase')).toMatchObject({ written: 'いらっしゃいませ' });
    expect(lex.find((e) => e.id === 'v:ni')?.pos).toBe('numeral');
  });
});

describe('prepareImport with translations', () => {
  it('keeps per-line English and records its source', async () => {
    const { prepareImport } = await import('./import');
    const bundle = JSON.stringify({
      kind: 'shizen-media-bundle', version: 1, source: { file: 'ep.ja.ass', format: 'ass' },
      translation: { language: 'en', source: 'embedded', label: 'Dialogue@L.Y' },
      segments: [{ idx: 0, start_ms: 0, end_ms: 1500, text: 'いらっしゃいませ', speaker: null, tokens: null, translation: 'Welcome!' }],
    });
    const prepared = prepareImport(bundle, 'ep.ja.shizen.json', []);
    if ('error' in prepared) throw new Error(prepared.error);
    expect(prepared.translationSource).toBe('English subtitles in your release (Dialogue@L.Y)');
    expect(prepared.segments[0]!.translation).toBe('Welcome!');
  });
});
