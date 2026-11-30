import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GlossView } from './Gloss';

describe('GlossView', () => {
  it('shows the dictionary meanings with the JMdict credit', () => {
    render(<GlossView gloss={{ id: '1', w: '鎮魂', r: 'ちんこん', m: ['repose of a soul', 'requiem'] }} />);
    expect(screen.getByText('repose of a soul')).toBeInTheDocument();
    expect(screen.getByText('requiem')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /JMdict, © Electronic Dictionary Research and Development Group, CC BY-SA 4.0/ }))
      .toHaveAttribute('href', 'https://www.edrdg.org/edrdg/licence.html');
  });
});
