// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router';
import type { FridgePage as FridgePageData } from '../../../shared/types.ts';
import { api } from '../../lib/api.ts';
import { renderWithClient } from '../../test/render.tsx';
import { FridgePage } from './FridgePage.tsx';

vi.mock('./TempChart.tsx', () => ({ TempChart: () => <div /> }));
vi.mock('../../lib/api.ts', () => ({
  api: { fridge: vi.fn(), assignLogger: vi.fn(), settings: vi.fn() },
}));

beforeEach(() => {
  vi.mocked(api.settings).mockResolvedValue({
    fridges: [],
    loggers: [
      { id: 'TL-0512', unit: 'C', fridgeId: 1 },
      { id: 'TL-0999', unit: 'C', fridgeId: null },
    ],
  });
});

const page = (id: number, name: string): FridgePageData => ({
  fridge: { id, branch: 'Jerusalem', name, loggerId: 'TL-0512' },
  period: { from: '2026-09-14', to: '2026-09-20' },
  readings: [{ ts: '2026-09-14T06:00:00', tempC: 3.8 }],
  analysis: {
    status: 'green',
    latest: { ts: '2026-09-14T06:00:00', tempC: 3.8 },
    excursions: [],
    gaps: [],
    errorReadings: 0,
    trendCPerDay: null,
    isWarming: false,
    minutesAboveLimit: 0,
  },
  loggerHistory: [],
});

function Jump({ to, label }: { to: string; label: string }) {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(to)}>
      {label}
    </button>
  );
}

function renderAt(path: string) {
  return renderWithClient(
    <MemoryRouter initialEntries={[path]}>
      <Jump to="/fridges/2" label="Other fridge" />
      <Jump to="/fridges/1?from=2026-09-14&to=2026-09-20" label="Same fridge" />
      <Routes>
        <Route path="/fridges/:id" element={<FridgePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('FridgePage', () => {
  it('goes back to the overview with the dates and filters it was opened with', async () => {
    vi.mocked(api.fridge).mockResolvedValue(page(1, 'Dairy'));
    renderAt('/fridges/1?from=2026-08-01&to=2026-08-07&branch=Jerusalem&status=red');

    const back = await screen.findByRole('link', { name: /All fridges/ });

    expect(back).toHaveAttribute(
      'href',
      '/?from=2026-08-01&to=2026-08-07&branch=Jerusalem&status=red',
    );
  });

  // The overview and a fridge page share one set of dates (SPEC §3).
  it('takes dates chosen on the fridge page back to the overview, with the other filters', async () => {
    const user = userEvent.setup();
    vi.mocked(api.fridge).mockResolvedValue(page(1, 'Dairy'));
    renderAt('/fridges/1?from=2026-08-01&to=2026-08-07&branch=Jerusalem&status=red');

    await user.click(await screen.findByRole('button', { name: 'Change dates' }));
    await user.clear(screen.getByLabelText('From'));
    await user.type(screen.getByLabelText('From'), '2026-09-14');
    await user.clear(screen.getByLabelText('To'));
    await user.type(screen.getByLabelText('To'), '2026-09-20');
    await user.click(screen.getByRole('button', { name: 'Show' }));

    expect(await screen.findByRole('link', { name: /All fridges/ })).toHaveAttribute(
      'href',
      '/?from=2026-09-14&to=2026-09-20&branch=Jerusalem&status=red',
    );
  });

  it('shows the last 7 days instead of dates it cannot show, and says why', async () => {
    vi.mocked(api.fridge).mockClear();
    vi.mocked(api.fridge).mockResolvedValue(page(1, 'Dairy'));
    renderAt('/fridges/1?from=2026-09-20&to=2026-09-14&branch=Jerusalem');

    expect(
      await screen.findByText(
        "Those dates can't be shown: the first date is after the last. Showing the last 7 days.",
      ),
    ).toBeInTheDocument();
    expect(api.fridge).not.toHaveBeenCalledWith(1, { from: '2026-09-20', to: '2026-09-14' });
    expect(screen.getByRole('link', { name: /All fridges/ })).toHaveAttribute(
      'href',
      '/?branch=Jerusalem',
    );
  });

  it('goes back to the plain overview when it was opened without any', async () => {
    vi.mocked(api.fridge).mockResolvedValue(page(1, 'Dairy'));
    renderAt('/fridges/1');

    expect(await screen.findByRole('link', { name: /All fridges/ })).toHaveAttribute('href', '/');
  });

  it('does not show the previous fridge while the next one loads', async () => {
    const user = userEvent.setup();
    let resolveNext: (value: FridgePageData) => void = () => {};
    vi.mocked(api.fridge).mockImplementation((id: number) => {
      if (id === 1) {
        return Promise.resolve(page(1, 'Dairy'));
      }
      return new Promise((resolve) => {
        resolveNext = resolve;
      });
    });

    renderAt('/fridges/1');
    expect(await screen.findByRole('heading', { name: 'Dairy' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Other fridge' }));

    expect(screen.getByText('Loading…')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Dairy' })).not.toBeInTheDocument();
    resolveNext(page(2, 'Pastry'));
    expect(await screen.findByRole('heading', { name: 'Pastry' })).toBeInTheDocument();
  });

  it('keeps this fridge on screen while a new period loads', async () => {
    const user = userEvent.setup();
    let calls = 0;
    let resolveNext: (value: FridgePageData) => void = () => {};
    vi.mocked(api.fridge).mockImplementation(() => {
      calls += 1;
      if (calls === 1) {
        return Promise.resolve(page(1, 'Dairy'));
      }
      return new Promise((resolve) => {
        resolveNext = resolve;
      });
    });

    renderAt('/fridges/1');
    expect(await screen.findByRole('heading', { name: 'Dairy' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Same fridge' }));

    expect(screen.getByRole('heading', { name: 'Dairy' })).toBeInTheDocument();
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
    resolveNext(page(1, 'Dairy'));
    expect(await screen.findByRole('heading', { name: 'Dairy' })).toBeInTheDocument();
  });

  // Haifa / Dairy in the sample week: one ERR cell, temperature flat over the last day.
  it('words a flat trend and a single error reading plainly', async () => {
    const haifa = page(1, 'Dairy');
    vi.mocked(api.fridge).mockResolvedValue({
      ...haifa,
      analysis: { ...haifa.analysis, status: 'amber', errorReadings: 1, trendCPerDay: 0 },
    });

    renderAt('/fridges/1');

    expect(await screen.findByText('Steady over the last day.')).toBeInTheDocument();
    expect(
      screen.getByText('The logger wrote an error instead of a temperature once.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/0°C a day/)).not.toBeInTheDocument();
    expect(screen.queryByText(/1 times/)).not.toBeInTheDocument();
  });

  it('explains the error marks on the chart only when there are error readings', async () => {
    const haifa = page(1, 'Dairy');
    vi.mocked(api.fridge).mockResolvedValue({
      ...haifa,
      analysis: { ...haifa.analysis, status: 'amber', errorReadings: 3 },
    });
    const { unmount } = renderAt('/fridges/1');
    expect(await screen.findByText('Error (ERR)')).toBeInTheDocument();
    unmount();

    vi.mocked(api.fridge).mockResolvedValue(page(1, 'Dairy'));
    renderAt('/fridges/1');
    expect(await screen.findByText('No data')).toBeInTheDocument();
    expect(screen.queryByText('Error (ERR)')).not.toBeInTheDocument();
  });

  it('tags each time above the limit in plain words and keeps the rules behind ⓘ', async () => {
    const base = page(1, 'Walk-in');
    const excursion = {
      end: '2026-09-16T05:00:00',
      endReason: 'recovered' as const,
      peakC: 8,
    };
    vi.mocked(api.fridge).mockResolvedValue({
      ...base,
      analysis: {
        ...base.analysis,
        status: 'red',
        excursions: [
          { ...excursion, start: '2026-09-16T01:00:00', durationMinutes: 240, brief: false },
          { ...excursion, start: '2026-09-17T06:00:00', durationMinutes: 15, brief: true },
        ],
        gaps: [{ start: '2026-09-18T06:15:00', end: '2026-09-18T08:30:00', minutes: 135 }],
        errorReadings: 2,
      },
      loggerHistory: [
        { loggerId: 'TL-0417', start: '2026-09-01T00:00:00', end: '2026-09-17T06:00:00' },
        { loggerId: 'TL-0512', start: '2026-09-17T06:00:00', end: null },
      ],
    });

    renderAt('/fridges/1');

    expect(await screen.findByRole('heading', { name: 'Times above 5°C' })).toBeInTheDocument();
    const table = within(screen.getByRole('list', { name: 'Times above 5°C' }));
    expect(table.getByText('Over 30 min')).toBeInTheDocument();
    expect(table.getByText('Door opening')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'About times above 5°C' })).toBeInTheDocument();
    expect(
      screen.getByText('Above 5°C for more than 30 minutes. Turns the fridge red.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('30 minutes or less, then back under. Listed, but not a problem.'),
    ).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'Missing readings' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'About missing readings' })).toBeInTheDocument();
    expect(screen.getByText('No data for more than 60 minutes.')).toBeInTheDocument();
    expect(screen.getByText('The logger wrote ERR instead of a temperature.')).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'Logger' })).toBeInTheDocument();
    expect(screen.getByText('since Thu 17/09/2026 06:00')).toBeInTheDocument();
    expect(screen.getByText('Tue 01/09/2026 00:00 to Thu 17/09/2026 06:00')).toBeInTheDocument();
    expect(screen.queryByText(/Readings follow the logger/)).not.toBeInTheDocument();
  });

  it('shows one short line when nothing went above the limit and nothing is missing', async () => {
    vi.mocked(api.fridge).mockResolvedValue(page(1, 'Dairy'));

    renderAt('/fridges/1');

    expect(await screen.findByText('Never above 5°C in these dates')).toBeInTheDocument();
    expect(screen.getByText('Nothing missing in these dates')).toBeInTheDocument();
    expect(screen.getByText('No logger yet')).toBeInTheDocument();
  });

  it('moves a logger into this fridge from its Logger section', async () => {
    const user = userEvent.setup();
    vi.mocked(api.fridge).mockResolvedValue(page(1, 'Dairy'));
    vi.mocked(api.assignLogger).mockResolvedValue({
      id: 9,
      loggerId: 'TL-0999',
      fridgeId: 1,
      start: '2026-09-21T08:00:00',
      end: null,
    });
    renderAt('/fridges/1');

    await user.click(await screen.findByRole('button', { name: 'Change logger' }));
    await user.type(screen.getByLabelText('Logger'), 'tl-0999');
    await user.clear(screen.getByLabelText('From'));
    await user.type(screen.getByLabelText('From'), '2026-09-21T08:00');
    await user.click(screen.getByRole('button', { name: 'Put in this fridge' }));

    expect(api.assignLogger).toHaveBeenCalledWith('tl-0999', 1, '2026-09-21T08:00');
    expect(await screen.findByRole('button', { name: 'Change logger' })).toBeInTheDocument();
  });

  describe('a logger ID nobody has used yet (likely a typo)', () => {
    beforeEach(() => {
      vi.mocked(api.assignLogger).mockClear();
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    const moveIn = async (typed: string) => {
      const user = userEvent.setup();
      vi.mocked(api.fridge).mockResolvedValue(page(1, 'Dairy'));
      vi.mocked(api.assignLogger).mockResolvedValue({
        id: 9,
        loggerId: 'TL-05120',
        fridgeId: 1,
        start: '2026-09-21T08:00:00',
        end: null,
      });
      renderAt('/fridges/1');
      await user.click(await screen.findByRole('button', { name: 'Change logger' }));
      await user.type(screen.getByLabelText('Logger'), typed);
      await user.click(screen.getByRole('button', { name: 'Put in this fridge' }));
    };

    it('asks before creating it, and moves nothing when Summer says no', async () => {
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
      await moveIn('tl 05120');
      expect(confirm).toHaveBeenCalledWith('TL-05120 is new. Create it?');
      expect(api.assignLogger).not.toHaveBeenCalled();
    });

    it('creates it and moves it in when she says yes', async () => {
      vi.spyOn(window, 'confirm').mockReturnValue(true);
      await moveIn('tl 05120');
      expect(api.assignLogger).toHaveBeenCalledWith('tl 05120', 1, expect.any(String));
    });

    it('does not ask about a logger we know', async () => {
      const confirm = vi.spyOn(window, 'confirm');
      await moveIn('TL-0999');
      expect(confirm).not.toHaveBeenCalled();
      expect(api.assignLogger).toHaveBeenCalled();
    });
  });

  it('says why a move was refused', async () => {
    const user = userEvent.setup();
    vi.mocked(api.fridge).mockResolvedValue(page(1, 'Dairy'));
    vi.mocked(api.assignLogger).mockRejectedValue(
      new Error('This move must come after Thu 17/09/2026 06:00'),
    );
    renderAt('/fridges/1');

    await user.click(await screen.findByRole('button', { name: 'Change logger' }));
    await user.type(screen.getByLabelText('Logger'), 'TL-0999');
    await user.click(screen.getByRole('button', { name: 'Put in this fridge' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This move must come after Thu 17/09/2026 06:00',
    );
  });
});
