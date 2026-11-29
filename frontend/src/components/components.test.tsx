import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { Dialog } from './Dialog';
import { JapaneseText } from './JapaneseText';
import { ProgressRing, SegmentedBar } from './Progress';
import { SyncStatusIndicator } from './SyncStatusIndicator';
import { Tabs } from './Tabs';
import { ProvenanceBadge, RegisterTag } from './Tag';

afterEach(cleanup);

describe('JapaneseText', () => {
  const props = { text: '食べる', reading: 'たべる' };

  it('shows only kana at the kana stage', () => {
    const { container } = render(<JapaneseText {...props} stage="kana" />);
    expect(container.textContent).toBe('たべる');
    expect(container.querySelector('ruby')).toBeNull();
  });

  it('puts the kanji above kana at the kana_kanji stage', () => {
    const { container } = render(<JapaneseText {...props} stage="kana_kanji" />);
    expect(container.querySelector('rt')!.textContent).toBe('食べる');
  });

  it('puts furigana above kanji at the furigana stage', () => {
    const { container } = render(<JapaneseText {...props} stage="furigana" />);
    expect(container.querySelector('rt')!.textContent).toBe('たべる');
  });

  it('uses per-part readings so okurigana stays outside the ruby', () => {
    const { container } = render(<JapaneseText text="食べる" parts={[{ text: '食', reading: 'た' }, { text: 'べる' }]} stage="furigana" />);
    const rubies = container.querySelectorAll('ruby');
    expect(rubies).toHaveLength(1);
    expect(rubies[0]!.querySelector('rt')!.textContent).toBe('た');
  });

  it('renders plain text at the kanji stage and always marks lang="ja"', () => {
    const { container } = render(<JapaneseText {...props} stage="kanji" />);
    expect(container.querySelector('ruby')).toBeNull();
    expect(container.querySelector('[lang="ja"]')!.textContent).toBe('食べる');
  });

  it('shows romaji only when asked', () => {
    render(<JapaneseText {...props} romaji="taberu" showRomaji />);
    expect(screen.getByText('taberu')).toBeInTheDocument();
  });
});

describe('labels', () => {
  it('distinguishes provenance clearly', () => {
    render(<><ProvenanceBadge provenance="authentic" source="Frieren E3" /><ProvenanceBadge provenance="generated" /></>);
    expect(screen.getByText('Authentic')).toBeInTheDocument();
    expect(screen.getByText('Frieren E3')).toBeInTheDocument();
    expect(screen.getByText('Generated').closest('[title]')!.getAttribute('title')).toMatch(/Not a quote/);
  });

  it('labels registers', () => {
    render(<RegisterTag register="rough" showJapanese />);
    expect(screen.getByText('Rough')).toBeInTheDocument();
    expect(screen.getByText('乱暴')).toHaveAttribute('lang', 'ja');
  });
});

describe('progress', () => {
  it('exposes ring value to assistive tech and clamps it', () => {
    render(<ProgressRing value={1.7} label="Kana learned" />);
    expect(screen.getByRole('progressbar', { name: 'Kana learned' })).toHaveAttribute('aria-valuenow', '100');
  });

  it('describes segmented bars in text', () => {
    render(<SegmentedBar label="Reading" segments={[{ key: 'a', label: 'Strong', count: 2, className: '' }, { key: 'b', label: 'New', count: 1, className: '' }]} />);
    expect(screen.getByRole('img', { name: 'Reading. Strong: 2, New: 1' })).toBeInTheDocument();
  });
});

describe('Tabs', () => {
  function Harness() {
    const [v, setV] = useState<'a' | 'b' | 'c'>('a');
    return <Tabs label="Filter" value={v} onChange={setV} items={[{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }, { key: 'c', label: 'C' }]} />;
  }

  it('moves selection with arrow keys and wraps', () => {
    render(<Harness />);
    const list = screen.getByRole('tablist', { name: 'Filter' });
    fireEvent.keyDown(list, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'B' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(list, { key: 'ArrowLeft' });
    fireEvent.keyDown(list, { key: 'ArrowLeft' });
    expect(screen.getByRole('tab', { name: 'C' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'A' })).toHaveAttribute('tabindex', '-1');
  });
});

describe('SyncStatusIndicator', () => {
  it('reports local-only state with pending changes', () => {
    render(<SyncStatusIndicator state="local_only" pendingCount={3} />);
    expect(screen.getByRole('status')).toHaveTextContent('Saved on this device');
    expect(screen.getByRole('status')).toHaveTextContent('3 changes not backed up yet');
  });

  it('shows errors', () => {
    render(<SyncStatusIndicator state="error" error="Network unreachable" />);
    expect(screen.getByRole('status')).toHaveTextContent('Sync failed');
    expect(screen.getByRole('status')).toHaveTextContent('Network unreachable');
  });
});

describe('Dialog', () => {
  it('renders its content when open and closes from the close button', () => {
    let closed = false;
    render(<Dialog open title="More" onClose={() => { closed = true; }}><p>Inside</p></Dialog>);
    expect(screen.getByText('Inside')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close', hidden: true }));
    expect(closed).toBe(true);
  });
});
