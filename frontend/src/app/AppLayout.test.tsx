import { cleanup, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { AppLayout } from './AppLayout';

afterEach(cleanup);
// jsdom has no scrolling; ScrollRestoration calls window.scrollTo on navigation.
window.scrollTo = () => {};

function renderAt(path: string) {
  const router = createMemoryRouter([{ path: '/', Component: AppLayout, children: [{ path: '*', Component: () => <p>page</p> }, { index: true, Component: () => <p>page</p> }] }], { initialEntries: [path] });
  return render(<RouterProvider router={router} />);
}

describe('AppLayout', () => {
  it('lists all seven sections in the main navigation and marks the current page', async () => {
    renderAt('/progress');
    const [sidebar, tabbar] = await screen.findAllByRole('navigation', { name: 'Main' });
    const links = within(sidebar!).getAllByRole('link');
    expect(links.map((l) => l.textContent?.replace(/[^\x20-\x7e]/g, '').trim())).toEqual(['Home', 'Learn', 'Review', 'Media', 'Vocabulary', 'Progress', 'Settings']);
    expect(within(sidebar!).getByRole('link', { name: /Progress/ })).toHaveAttribute('aria-current', 'page');
    // Phone tab bar: four primary tabs plus "More", which reflects a secondary page.
    expect(within(tabbar!).getAllByRole('link')).toHaveLength(4);
    expect(within(tabbar!).getByRole('button', { name: /Progress/ })).toHaveAttribute('aria-current', 'page');
  });

  it('has a skip link and a main landmark', async () => {
    renderAt('/');
    expect(await screen.findByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
    expect(document.title).toBe('SHIZEN 自然');
  });
});
