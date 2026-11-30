import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const playLine = vi.fn(async () => true);
vi.mock('../services/lesson-audio', () => ({ playLine: (...a: unknown[]) => playLine(...(a as [])) }));
vi.mock('../services/word-audio', () => ({
  useWordLines: (id?: string) => (id === 'v:sumimasen'
    ? [{ mediaId: 'm1', idx: 4, start_ms: 389400, end_ms: 391000, text: 'はい！ すみません', translation: 'Yes! Sorry.', title: 'Polar Bear Cafe · Ep2' }]
    : []),
}));

import { ListenButton } from './ListenButton';

describe('ListenButton', () => {
  it('plays a real line from the learner\'s episodes and says where it is from', async () => {
    const user = userEvent.setup();
    render(<ListenButton text="すみません" vocabId="v:sumimasen" />);
    await user.click(screen.getByRole('button', { name: 'Listen: すみません' }));
    expect(playLine).toHaveBeenCalledWith('m1', 389400, 391000);
    expect(await screen.findByText('はい！ すみません')).toBeInTheDocument();
    expect(screen.getByText(/Polar Bear Cafe · Ep2/)).toBeInTheDocument();
  });

  it('renders nothing in realOnly mode when the word has no real line', () => {
    const { container } = render(<ListenButton text="はじめまして" vocabId="v:hajimemashite" realOnly />);
    expect(container).toBeEmptyDOMElement();
  });
});
