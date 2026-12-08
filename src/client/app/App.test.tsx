// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { api } from '../lib/api.ts';
import { renderWithClient } from '../test/render.tsx';
import { App } from './App.tsx';

vi.mock('../lib/api.ts', () => ({
  api: { overview: vi.fn(), fridge: vi.fn(), report: vi.fn(), settings: vi.fn() },
}));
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

    it('brings the dates and branch back from the report, but not its own filter', async () => {
      vi.mocked(api.report).mockReturnValue(new Promise(() => {}));
      vi.mocked(api.settings).mockReturnValue(new Promise(() => {}));
      renderAt('/report?from=2026-08-01&to=2026-08-07&branch=Haifa&times=over');

      const links = [
        await screen.findByRole('link', { name: /^Squanchy/ }),
        ...screen.getAllByRole('link', { name: 'Fridges' }),
      ];
      links.forEach((link) =>
        expect(link).toHaveAttribute('href', '/?from=2026-08-01&to=2026-08-07&branch=Haifa'),
      );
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

  describe('the way to the report', () => {
    it('takes the dates and branch along from the overview and a fridge, not the colour', async () => {
      vi.mocked(api.fridge).mockReturnValue(new Promise(() => {}));
      renderAt('/fridges/1?from=2026-08-01&to=2026-08-07&branch=Haifa&status=red');

      const links = await screen.findAllByRole('link', { name: 'Report' });
      expect(links).toHaveLength(2);
      links.forEach((link) =>
        expect(link).toHaveAttribute('href', '/report?from=2026-08-01&to=2026-08-07&branch=Haifa'),
      );
    });

    it('keeps the report as it is when "Report" is clicked on the report', async () => {
      vi.mocked(api.report).mockReturnValue(new Promise(() => {}));
      vi.mocked(api.settings).mockReturnValue(new Promise(() => {}));
      renderAt('/report?branch=Haifa&times=door');

      const links = await screen.findAllByRole('link', { name: 'Report' });
      links.forEach((link) =>
        expect(link).toHaveAttribute('href', '/report?branch=Haifa&times=door'),
      );
    });
  });
});
