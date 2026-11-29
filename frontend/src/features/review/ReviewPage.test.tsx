import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../services/db';
import { defaultExerciseProvider, type ExerciseProvider } from './exercise-provider';
import { ReviewPage } from './ReviewPage';
import { fixtureProvider, NOW, resetDb, seedReviewed } from './test-fixtures';

const now = () => NOW;

function renderPage(provider: ExerciseProvider = fixtureProvider) {
  return render(
    <MemoryRouter>
      <ReviewPage provider={provider} now={now} />
    </MemoryRouter>,
  );
}

async function startSession() {
  fireEvent.click(await screen.findByRole('button', { name: 'Start' }));
}

beforeEach(resetDb);
afterEach(cleanup);

describe('ReviewPage empty state', () => {
  it('says honestly that nothing is due and links to Learn', async () => {
    renderPage();
    const link = await screen.findByRole('link', { name: /Nothing due — learn something new/ });
    expect(link).toHaveAttribute('href', '/learn');
  });

  it('tells when the next review is', async () => {
    await seedReviewed('v:taberu', 'written_production', 0);
    renderPage();
    expect(await screen.findByText(/Next review in \d+ days/)).toBeInTheDocument();
  });
});

describe('ReviewPage overview', () => {
  it('shows session size and a calm remaining note instead of the whole backlog', async () => {
    for (let i = 0; i < 6; i++) await seedReviewed(`v:x${i}`, 'reading', 40 + i);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Low energy/ }));
    expect(await screen.findByText(/3 reviews · about 1 min/)).toBeInTheDocument();
    expect(screen.getByText(/3 more are waiting\. No need to catch up all at once/)).toBeInTheDocument();
  });

  it('is honest when the exercise generator is not wired', async () => {
    await seedReviewed('v:taberu', 'written_production', 30);
    renderPage(defaultExerciseProvider);
    expect(await screen.findByRole('note')).toHaveTextContent(/isn't connected yet/);
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();
  });
});

describe('ReviewPage session', () => {
  it('auto-graded: checks a Japanese answer, records the event and updates the schedule', async () => {
    const before = await seedReviewed('v:taberu', 'written_production', 30);
    renderPage();
    await startSession();

    expect(await screen.findByText('Fill the gap')).toBeInTheDocument();
    expect(screen.getByTestId('provenance')).toHaveTextContent('Generated practice sentence');
    expect(screen.getByRole('list', { name: 'Register' })).toHaveTextContent('casual');

    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: '食べ' } });
    // Enter while an IME is composing must not submit.
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    fireEvent.compositionStart(input);
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    fireEvent.compositionEnd(input);
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(await screen.findByRole('status')).toHaveTextContent('Correct');
    fireEvent.click(screen.getByRole('button', { name: /Continue · next in/ }));

    expect(await screen.findByRole('heading', { name: 'Session done' })).toBeInTheDocument();
    expect(screen.getByText("You're all caught up.")).toBeInTheDocument();

    const events = await db.review_events.toArray();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      item_id: 'v:taberu', skill: 'written_production', grade: 'good', exercise_type: 'cloze_produce',
      sentence_id: 's:taberu-1', errors: [], reviewed_at: NOW.toISOString(),
    });
    const row = (await db.review_schedule.get(before.id))!;
    expect(row.memory.reps).toBe(2);
    expect(Date.parse(row.memory.due)).toBeGreaterThan(NOW.getTime());
    expect(row.successful_recalls).toBe(2);
    expect(await db.outbox.count()).toBe(2);
  });

  it('self-graded with a hint: good/easy are locked and keys 1–4 grade', async () => {
    const before = await seedReviewed('v:mizu', 'recall', 30);
    renderPage();
    await startSession();

    fireEvent.click(await screen.findByRole('button', { name: 'Show hint' }));
    expect(screen.getByText(/You drink it/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reveal answer' }));

    expect(await screen.findByText('water')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Good/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^Easy/ })).toBeDisabled();
    // Interval previews on the buttons.
    expect(screen.getByRole('button', { name: /^Again/ })).toHaveTextContent(/\d+(m|h)/);

    fireEvent.keyDown(window, { key: '4' }); // locked: ignored
    fireEvent.keyDown(window, { key: '2' });

    await screen.findByRole('heading', { name: 'Session done' });
    const events = await db.review_events.toArray();
    expect(events.map((e) => e.grade)).toEqual(['hard']);
    const row = (await db.review_schedule.get(before.id))!;
    expect(row.successful_recalls).toBe(1); // hinted: not an independent recall
  });

  it('auto_then_self: learner can override the suggested grade', async () => {
    await seedReviewed('v:neko', 'recall', 30);
    renderPage();
    await startSession();
    const input = await screen.findByRole('textbox');
    fireEvent.change(input, { target: { value: 'いぬ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Not quite');
    expect(screen.getByRole('button', { name: /^Again/ }).className).toMatch(/ring-2/);
    fireEvent.click(screen.getByRole('button', { name: /^Hard/ }));
    await screen.findByRole('heading', { name: 'Session done' });
    expect((await db.review_events.toArray())[0]!.grade).toBe('hard');
  });

  it('skips tasks without an exercise and says so', async () => {
    await seedReviewed('v:unknown', 'reading', 30);
    renderPage();
    await startSession();
    await screen.findByRole('heading', { name: 'Session ended' });
    expect(screen.getByText(/1 item was skipped because no exercise exists/)).toBeInTheDocument();
    expect(await db.review_events.count()).toBe(0);
  });

  it('runs several tasks and can end early with a calm summary', async () => {
    await seedReviewed('v:taberu', 'written_production', 30);
    await seedReviewed('v:mizu', 'recall', 31);
    await seedReviewed('v:neko', 'recall', 32);
    renderPage();
    await startSession();
    expect(await screen.findByText('1 of 3')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'End session' }));
    });
    await screen.findByRole('heading', { name: 'Session ended' });
    expect(screen.getByText(/3 reviews are still waiting/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Another short session' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled());
  });
});
