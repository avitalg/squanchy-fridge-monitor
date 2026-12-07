// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router';
import type { FridgePage as FridgePageData } from '../../../shared/types.ts';
import { api } from '../../lib/api.ts';
import { renderWithClient } from '../../test/render.tsx';
import { FridgePage } from './FridgePage.tsx';

vi.mock('./TempChart.tsx', () => ({ TempChart: () => <div /> }));
vi.mock('../../lib/api.ts', () => ({ api: { fridge: vi.fn() } }));

const page = (id: number, name: string): FridgePageData => ({
  fridge: { id, branch: 'Jerusalem', name, limitC: 5, loggerId: 'TL-0512' },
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

  it('names each section plainly and explains long, short, gaps and errors', async () => {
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
    });

    renderAt('/fridges/1');

    expect(await screen.findByRole('heading', { name: 'Times above 5°C' })).toBeInTheDocument();
    const lines = screen.getAllByRole('listitem').map((item) => item.textContent);
    expect(lines).toContain('Long: over 30 minutes. Turns the fridge red.');
    expect(lines).toContain(
      'Short: 30 minutes or less, like a door opening. Listed, but not a problem.',
    );
    expect(screen.getByRole('columnheader', { name: 'Type' })).toBeInTheDocument();
    expect(screen.getByText('Long')).toBeInTheDocument();
    expect(screen.getByText('Short')).toBeInTheDocument();
    expect(screen.queryByText(/1 long, 1 short/)).not.toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'Missing readings' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'A gap is more than 60 minutes without a reading. An error is a reading the logger wrote as ERR. Either one turns the fridge amber.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Loggers in this fridge' })).toBeInTheDocument();
  });

  it('says plainly when nothing went above the limit and nothing is missing', async () => {
    vi.mocked(api.fridge).mockResolvedValue(page(1, 'Dairy'));

    renderAt('/fridges/1');

    expect(await screen.findByText('Never above 5°C in these dates.')).toBeInTheDocument();
    expect(
      screen.getByText('Nothing missing: a reading at least every 60 minutes, and no errors.'),
    ).toBeInTheDocument();
  });
});
