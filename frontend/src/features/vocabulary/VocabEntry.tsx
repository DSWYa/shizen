import { SKILLS, type ReviewScheduleRow, type UserVocabularyRow, type VocabularyItem } from '@shizen/engine';
import { cx, JapaneseText, ListenButton, Pill, RegisterTag, type PillTone } from '../../components';
import { bandFor, idLabel, SKILL_LABELS, type MasteryBand } from '../../hooks/stats';

const STATUS: Record<UserVocabularyRow['status'], { label: string; tone: PillTone }> = {
  unseen: { label: 'Not met yet', tone: 'neutral' },
  introduced: { label: 'Introduced', tone: 'sora' },
  learning: { label: 'Learning', tone: 'fuji' },
  known: { label: 'Known', tone: 'wakatake' },
  ignored: { label: 'Ignored', tone: 'neutral' },
};

const INTENT: Record<VocabularyItem['intent'], string> = {
  active: 'To use',
  passive: 'To understand',
  recognition: 'To recognise',
};

const BAND_STYLE: Record<MasteryBand, string> = {
  new: 'border-sumi-500 text-washi-400',
  fragile: 'border-kohaku-500/50 text-kohaku-300',
  steady: 'border-fuji-500/60 text-fuji-300',
  strong: 'border-wakatake-500/60 text-wakatake-300 bg-wakatake-900/40',
};
const BAND_LABEL: Record<MasteryBand, string> = { new: 'new', fragile: 'fragile', steady: 'steady', strong: 'strong' };

/** One vocabulary row: written form, reading, meaning, register, intent and per-skill status. */
export function VocabEntry({ row, item, schedule = [], compact = false }: {
  row: UserVocabularyRow; item?: VocabularyItem; schedule?: ReviewScheduleRow[]; compact?: boolean;
}) {
  const intent = row.intent_override ?? item?.intent;
  const status = STATUS[row.status];
  return (
    <div className={cx('flex gap-4', compact ? 'items-center py-2.5' : 'flex-col py-4 sm:flex-row sm:items-start')}>
      <div className={cx('min-w-0', compact ? 'flex-1' : 'sm:w-48 sm:shrink-0')}>
        {item ? (
          <JapaneseText text={item.written} reading={item.reading} stage="furigana"
            className={cx('font-medium text-washi-50', compact ? 'text-lg' : 'text-2xl')} />
        ) : (
          <span className={cx('font-medium text-washi-100', compact ? 'text-base' : 'text-lg')} title="Curriculum details not loaded">
            {idLabel(row.item_id)}
          </span>
        )}
        {compact && <p className="truncate text-sm text-washi-400">{item?.meanings.join(', ') ?? 'Details arrive with the curriculum'}</p>}
      </div>

      {compact ? (
        <Pill tone={status.tone}>{status.label}</Pill>
      ) : (
        <div className="min-w-0 flex-1">
          <p className="text-[0.9375rem] text-washi-100">{item?.meanings.join('; ') ?? <span className="text-washi-500">Meaning not available until the curriculum is loaded.</span>}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Pill tone={status.tone}>{status.label}</Pill>
            {intent && <Pill>{INTENT[intent]}</Pill>}
            {item?.registers.map((r) => <RegisterTag key={r} register={r} />)}
          </div>
          {item && <div className="mt-2"><ListenButton text={item.reading} vocabId={item.id} realOnly /></div>}
          {schedule.length > 0 && (
            <ul aria-label="Skill status" className="mt-3 flex flex-wrap gap-1.5">
              {[...schedule].sort((a, b) => SKILLS.indexOf(a.skill) - SKILLS.indexOf(b.skill)).map((s) => {
                const band = bandFor(s);
                return (
                  <li key={s.id} className={cx('rounded-md border px-2 py-0.5 text-xs', BAND_STYLE[band])}>
                    {SKILL_LABELS[s.skill].en} <span className="opacity-70">{BAND_LABEL[band]}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
