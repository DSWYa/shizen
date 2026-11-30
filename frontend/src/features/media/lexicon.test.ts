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
