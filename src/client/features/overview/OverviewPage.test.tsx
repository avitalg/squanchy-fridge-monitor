// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router';
import type { FridgeSummary, Overview, Status } from '../../../shared/types.ts';
import { api } from '../../lib/api.ts';
import { renderWithClient } from '../../test/render.tsx';
import { OverviewPage } from './OverviewPage.tsx';

vi.mock('../../lib/api.ts', () => ({ api: { overview: vi.fn() } }));

function fridge(id: number, branch: string, name: string, status: Status): FridgeSummary {
  return {
    id,
    branch,
    name,
    loggerId: 'TL-0001',
    analysis: {
      status,
      latest: status === 'grey' ? null : { ts: '2026-09-14T06:00:00', tempC: 3.5 },
      excursions: [],
      gaps: [],
      errorReadings: 0,
      trendCPerDay: null,
      isWarming: false,
      minutesAboveLimit: 0,
    },
  };
}

const overview: Overview = {
  period: { from: '2026-09-14', to: '2026-09-20' },
  branches: [
    {
      branch: 'Haifa',
      fridges: [fridge(1, 'Haifa', 'Dairy', 'red'), fridge(2, 'Haifa', 'Pastry', 'green')],
    },
    { branch: 'Jerusalem', fridges: [fridge(3, 'Jerusalem', 'Walk-in', 'amber')] },
  ],
};

const names = () => screen.getAllByRole('link').map((link) => link.textContent);

describe('OverviewPage links to a fridge', () => {
  it('carry the dates and the filters, so coming back finds the overview as it was left', async () => {
    vi.mocked(api.overview).mockResolvedValue(overview);
    renderWithClient(
      <MemoryRouter initialEntries={['/?from=2026-08-01&to=2026-08-07&branch=Haifa&status=red']}>
        <OverviewPage />
      </MemoryRouter>,
    );

    const link = await screen.findByRole('link', { name: /Dairy/ });

    expect(link).toHaveAttribute(
      'href',
      '/fridges/1?from=2026-08-01&to=2026-08-07&branch=Haifa&status=red',
    );
  });
});

describe('OverviewPage filters', () => {
  beforeEach(() => {
    vi.mocked(api.overview).mockResolvedValue(overview);
  });

  it('filters by status, by branch, and by both together', async () => {
    const user = userEvent.setup();
    renderWithClient(
      <MemoryRouter>
        <OverviewPage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('link', { name: /Dairy/ })).toBeInTheDocument();
    expect(names().join(' ')).toMatch(/Dairy/);
    expect(names().join(' ')).toMatch(/Pastry/);
    expect(names().join(' ')).toMatch(/Walk-in/);

    await user.click(screen.getByRole('button', { name: /^Problem/ }));
    expect(screen.getByRole('button', { name: /^Problem/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('link', { name: /Dairy/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Pastry/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Walk-in/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Jerusalem' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Problem/ }));
    expect(screen.getByRole('link', { name: /Walk-in/ })).toBeInTheDocument();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Branch' }), 'Haifa');
    expect(screen.getByRole('link', { name: /Dairy/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Pastry/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Walk-in/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Problem/ }));
    expect(screen.getByRole('link', { name: /Dairy/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Pastry/ })).not.toBeInTheDocument();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Branch' }), 'Jerusalem');
    expect(screen.getByText('No fridges match these filters.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Walk-in/ })).not.toBeInTheDocument();
  });
});

describe('OverviewPage layout', () => {
  it('puts the fridges that need attention first and lists the rest as all good', async () => {
    vi.mocked(api.overview).mockResolvedValue(overview);
    renderWithClient(
      <MemoryRouter>
        <OverviewPage />
      </MemoryRouter>,
    );

    const attention = within(await screen.findByRole('region', { name: 'Needs attention' }));
    expect(attention.getByRole('link', { name: /Haifa Dairy/ })).toBeInTheDocument();
    expect(attention.getByRole('link', { name: /Jerusalem Walk-in/ })).toBeInTheDocument();
    expect(attention.queryByRole('link', { name: /Pastry/ })).not.toBeInTheDocument();

    const allGood = within(screen.getByRole('region', { name: 'All good' }));
    expect(allGood.getByRole('link', { name: /Haifa Pastry/ })).toBeInTheDocument();
    expect(allGood.queryByRole('link', { name: /Dairy/ })).not.toBeInTheDocument();
  });
});

describe('OverviewPage fridges without readings', () => {
  it('lists fridges waiting for a file in short rows, and keeps a fridge with no logger as a card', async () => {
    const noLogger = { ...fridge(5, 'Holon', 'Walk-in', 'grey'), loggerId: null };
    vi.mocked(api.overview).mockResolvedValue({
      period: { from: '2026-09-21', to: '2026-09-27' },
      branches: [
        { branch: 'Eilat', fridges: [fridge(4, 'Eilat', 'Dairy', 'red')] },
        { branch: 'Ashdod', fridges: [fridge(6, 'Ashdod', 'Dairy', 'grey')] },
        { branch: 'Holon', fridges: [noLogger] },
      ],
    });
    renderWithClient(
      <MemoryRouter>
        <OverviewPage />
      </MemoryRouter>,
    );

    const attention = within(await screen.findByRole('region', { name: 'Needs attention' }));
    expect(attention.getByRole('link', { name: /Eilat Dairy/ })).toBeInTheDocument();
    expect(attention.getByRole('link', { name: /Holon Walk-in/ })).toBeInTheDocument();
    expect(attention.queryByRole('link', { name: /Ashdod Dairy/ })).not.toBeInTheDocument();

    const waiting = within(screen.getByRole('region', { name: 'Waiting for files' }));
    expect(waiting.getByRole('link', { name: /Ashdod Dairy/ })).toBeInTheDocument();
    expect(waiting.getByText('No readings for these dates')).toBeInTheDocument();
    expect(waiting.getByRole('link', { name: 'Upload files' })).toHaveAttribute('href', '/upload');
  });
});

describe('OverviewPage data', () => {
  it('shows the fridges at once when Summer comes back to the overview', async () => {
    const user = userEvent.setup();
    vi.mocked(api.overview).mockResolvedValue(overview);
    renderWithClient(
      <MemoryRouter>
        <Link to="/">Fridges</Link>
        <Link to="/upload">Upload</Link>
        <Routes>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/upload" element={<p>Upload page</p>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByRole('link', { name: /Dairy/ })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Upload' }));
    expect(screen.getByText('Upload page')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Fridges' }));

    expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Dairy/ })).toBeInTheDocument();
  });

  it('shows an error when the overview cannot load', async () => {
    vi.mocked(api.overview).mockRejectedValue(new Error('Server is down'));
    renderWithClient(
      <MemoryRouter>
        <OverviewPage />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Server is down');
  });
});

describe('OverviewPage URL', () => {
  function Url() {
    return <p data-testid="url">{useLocation().search}</p>;
  }

  const renderAt = (path: string) =>
    renderWithClient(
      <MemoryRouter initialEntries={[path]}>
        <OverviewPage />
        <Url />
      </MemoryRouter>,
    );

  beforeEach(() => {
    vi.mocked(api.overview).mockClear();
    vi.mocked(api.overview).mockResolvedValue(overview);
  });

  it('shows the last 7 days instead of dates it cannot show, and says why', async () => {
    renderAt('/?from=2025-01-01&to=2026-09-20&status=red');

    expect(
      await screen.findByText(
        "Those dates can't be shown: choose at most 366 days. Showing the last 7 days.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByTestId('url')).toHaveTextContent('?status=red');
    expect(api.overview).not.toHaveBeenCalledWith({ from: '2025-01-01', to: '2026-09-20' });
    expect(screen.getByRole('heading', { name: 'Fridges' })).toBeInTheDocument();
  });

  it('matches a branch in any case and writes it the way it is stored', async () => {
    renderAt('/?branch=haifa');

    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('?branch=Haifa'));
    expect(screen.getByRole('combobox', { name: 'Branch' })).toHaveValue('Haifa');
    expect(screen.queryByRole('link', { name: /Walk-in/ })).not.toBeInTheDocument();
  });

  it('says so when the branch does not exist, and shows all branches', async () => {
    renderAt('/?branch=Nowhere');

    expect(
      await screen.findByText('There is no branch called "Nowhere". Showing all branches.'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('url')).toHaveTextContent('');
    expect(screen.getByRole('link', { name: /Walk-in/ })).toBeInTheDocument();
  });
});
