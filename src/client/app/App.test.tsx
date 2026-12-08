// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { api } from '../lib/api.ts';
import { renderWithClient } from '../test/render.tsx';
import { App } from './App.tsx';

vi.mock('../lib/api.ts', () => ({ api: { overview: vi.fn(), fridge: vi.fn() } }));
vi.mock('../features/fridge/TempChart.tsx', () => ({ TempChart: () => <div /> }));

describe('App', () => {
  it('goes back to all fridges from the Squanchy logo', async () => {
    const user = userEvent.setup();
    vi.mocked(api.overview).mockResolvedValue({ period: null, branches: [] });
    renderWithClient(
      <MemoryRouter initialEntries={['/upload']}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: 'Upload logger files' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /^Squanchy/ }));

    expect(await screen.findByRole('heading', { name: 'Fridges' })).toBeInTheDocument();
  });

  const renderAt = (path: string) =>
    renderWithClient(
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>,
    );

  it('names the logo link by its visible text', async () => {
    vi.mocked(api.overview).mockResolvedValue({ period: null, branches: [] });
    renderAt('/upload');

    const logo = await screen.findByRole('link', { name: /^Squanchy/ });
    expect(logo).not.toHaveAttribute('aria-label');
  });

  it('gives each page its own title, so a screen reader and the tab list say where you are', async () => {
    const user = userEvent.setup();
    vi.mocked(api.overview).mockResolvedValue({ period: null, branches: [] });
    renderAt('/upload');

    await waitFor(() => expect(document.title).toBe('Upload · Squanchy Bakery'));
    await user.click(screen.getByRole('link', { name: /^Squanchy/ }));
    await waitFor(() => expect(document.title).toBe('Fridges · Squanchy Bakery'));
  });

  it('lets a keyboard user skip the menu', async () => {
    vi.mocked(api.overview).mockResolvedValue({ period: null, branches: [] });
    renderAt('/upload');

    const skip = await screen.findByRole('link', { name: 'Skip to content' });
    expect(skip).toHaveAttribute('href', '#main');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
  });

  it('has a heading and a title on a page that does not exist', async () => {
    renderAt('/nope');

    expect(await screen.findByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    expect(document.title).toBe('Page not found · Squanchy Bakery');
  });

  describe('every way back to all fridges', () => {
    const query = '?from=2026-08-01&to=2026-08-07&status=red';

    it('brings the dates and filters back from a fridge page: logo, menu and phone button alike', async () => {
      vi.mocked(api.fridge).mockReturnValue(new Promise(() => {}));
      renderAt(`/fridges/1${query}`);

      const links = [
        await screen.findByRole('link', { name: /^Squanchy/ }),
        ...screen.getAllByRole('link', { name: 'Fridges' }),
      ];
      expect(links).toHaveLength(3);
      links.forEach((link) => expect(link).toHaveAttribute('href', `/${query}`));
    });

    it('keeps the dates when "Fridges" is clicked on the overview itself', async () => {
      renderAt(`/${query}`);

      const links = [
        await screen.findByRole('link', { name: /^Squanchy/ }),
        ...screen.getAllByRole('link', { name: 'Fridges' }),
      ];
      links.forEach((link) => expect(link).toHaveAttribute('href', `/${query}`));
    });

    it('goes to the plain overview from a page that has no overview dates', async () => {
      renderAt(`/upload${query}`);

      const links = [
        await screen.findByRole('link', { name: /^Squanchy/ }),
        ...screen.getAllByRole('link', { name: 'Fridges' }),
      ];
      links.forEach((link) => expect(link).toHaveAttribute('href', '/'));
    });
  });
});
