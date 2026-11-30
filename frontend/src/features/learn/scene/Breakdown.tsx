import { useMemo } from 'react';
import type { GrammarPoint, SentenceToken } from '@shizen/engine';
import { breakdownRows } from '@shizen/engine';
import { content } from '@shizen/engine/content';
import { cx, Pill, RegisterTag } from '../../../components';
import { DICTIONARY_CREDIT } from '../../media/dictionary-credit';
import { GrammarIntro, VocabIntro } from '../steps';
import { renderPiece, useScript } from '../../../hooks/use-script';

/**
 * Every word in the scene, one row each. New words and new grammar get the full
 * introduction; words already met get one line, so the explanation goes where
 * it's needed.
 */
export function Breakdown({ tokens, known, newItemIds, grammarIds }: {
  tokens: readonly SentenceToken[];
  known: ReadonlySet<string>;
  newItemIds: readonly string[];
  grammarIds: readonly string[];
}) {
  const newSet = useMemo(() => new Set(newItemIds), [newItemIds]);
  const rows = useMemo(() => breakdownRows(tokens, content, known, newSet), [tokens, known, newSet]);
  const newVocab = [...new Set(rows.flatMap((r) => (r.kind === 'vocab' && r.isNew ? [r.item.id] : [])))];
  const grammar = grammarIds.map((id) => content.grammar.get(id)).filter((g): g is GrammarPoint => !!g);
  const newGrammar = grammar.filter((g) => newSet.has(g.id));
  const otherGrammar = grammar.filter((g) => !newSet.has(g.id));
  const hasGloss = rows.some((r) => r.kind === 'gloss');
  const script = useScript();

  return (
    <div className="space-y-5">
      <div>
        <h3 className="mb-2 text-sm font-medium text-washi-400">Word by word</h3>
        <ol className="divide-y divide-sumi-600/60 rounded-(--radius-control) border border-sumi-600 bg-sumi-850/70">
          {rows.map((r, i) => (
            <li key={i} className={cx('flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2', r.kind === 'vocab' && r.isNew && 'bg-fuji-950/50')}>
              <span lang="ja" className={cx('min-w-14 text-lg', r.kind === 'vocab' && r.isNew ? 'text-fuji-200' : 'text-washi-50')}>
                {(() => {
                  const p = script.token({ surface: r.surface, reading: r.reading, vocabId: r.kind === 'vocab' ? r.item.id : undefined });
                  return <>{renderPiece(p)}{r.reading && !p.kana && !p.ruby && <span className="ml-1.5 text-sm text-washi-400">{r.reading}</span>}</>;
                })()}
              </span>
              {r.kind === 'vocab' && (
                <>
                  <span className="text-washi-200">{r.item.meanings.slice(0, 2).join('; ')}</span>
                  {r.isNew ? <Pill tone="fuji">New</Pill> : r.known ? <Pill tone="wakatake">Met before</Pill> : <Pill tone="neutral" title="In SHIZEN's course, taught in a later lesson">Later lesson</Pill>}
                  {r.surface !== r.item.written && r.surface !== r.item.reading && script.word(r.item).text !== script.token({ surface: r.surface, reading: r.reading, vocabId: r.item.id }).text && (
                    <span className="text-xs text-washi-500">form of <span lang="ja">{script.word(r.item).text}</span></span>
                  )}
                </>
              )}
              {r.kind === 'grammar-word' && (
                <>
                  <span className="text-washi-300">
                    <span className="text-washi-500">usually: </span>{r.fw.uses.join(' · ')}
                  </span>
                  {r.fw.registers.filter((x) => x !== 'neutral').map((x) => <RegisterTag key={x} register={x} />)}
                </>
              )}
              {r.kind === 'gloss' && (
                <>
                  <span className="text-washi-300">{r.gloss.m.slice(0, 2).join('; ')}</span>
                  <span className="text-xs text-washi-500">dictionary</span>
                </>
              )}
              {r.kind === 'other' && <span className="text-sm text-washi-500">no entry yet (a name, a sound, or a word the dictionary didn't match)</span>}
            </li>
          ))}
        </ol>
        <p className="mt-1.5 text-xs text-washi-500">
          Particles and endings show their usual uses; only one applies here.
          {hasGloss && (
            <> Words marked “dictionary” aren't in SHIZEN's lessons yet; meanings from{' '}
              <a href={DICTIONARY_CREDIT.url} target="_blank" rel="noreferrer" className="underline">{DICTIONARY_CREDIT.text}</a>.</>
          )}
        </p>
      </div>

      {otherGrammar.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-medium text-washi-400">Grammar in this line</h3>
          <ul className="space-y-1.5">
            {otherGrammar.map((g) => (
              <li key={g.id} className="flex flex-wrap items-baseline gap-2 text-sm">
                <span lang="ja" className="text-washi-50">{g.pattern}</span>
                <span className="text-washi-300">{g.title}</span>
                {g.registers.filter((x) => x !== 'neutral').map((x) => <RegisterTag key={x} register={x} />)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {(newVocab.length > 0 || newGrammar.length > 0) && (
        <div className="space-y-4">
          <h3 className="text-sm font-medium text-washi-400">New today</h3>
          {newVocab.map((id) => {
            const v = content.vocab.get(id)!;
            return (
              <div key={id} className="rounded-(--radius-control) border border-fuji-800/60 bg-fuji-950/40 p-4">
                <VocabIntro v={v} />
              </div>
            );
          })}
          {newGrammar.map((g) => (
            <div key={g.id} className="rounded-(--radius-control) border border-fuji-800/60 bg-fuji-950/40 p-4">
              <GrammarIntro g={g} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

