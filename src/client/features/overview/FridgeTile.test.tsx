// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { FridgeSummary } from '../../../shared/types.ts';
import { FridgeRow, FridgeTile } from './FridgeTile.tsx';

const rishon: FridgeSummary = {
  id: 6,
  branch: 'Rishon LeZion',
  name: 'Cream cakes',
  loggerId: 'TL-0388',
  analysis: {
    status: 'red',
    latest: { ts: '2026-09-14T06:45:00', tempC: 7.1 },
    excursions: [
      {
        start: '2026-09-14T06:15:00',
        end: null,
        endReason: 'ongoing',
        durationMinutes: 30,
        peakC: 7.1,
        brief: false,
      },
    ],
    gaps: [],
    errorReadings: 0,
    trendCPerDay: null,
    isWarming: false,
    minutesAboveLimit: 30,
  },
};

const renderTile = (fridge: FridgeSummary) =>
  render(
    <MemoryRouter>
      <FridgeTile fridge={fridge} />
    </MemoryRouter>,
  );

describe('FridgeTile', () => {
  it('shows the fridge, its latest temperature and its main problem', () => {
    renderTile(rishon);
    expect(screen.getByText('Cream cakes')).toBeInTheDocument();
    expect(screen.getByText('7.1°C')).toBeInTheDocument();
    expect(screen.getByText('Above 5°C since Mon 14/09 06:15 (peak 7.1°C)')).toBeInTheDocument();
  });

  it('links to the fridge page and says its status in words', () => {
    renderTile(rishon);
    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', '/fridges/6');
    expect(link).toHaveAccessibleName(/problem/i);
  });

  // A custom aria-label replaces the link's text: it left out the temperature, and it didn't
  // match what is on the screen (WCAG 2.5.3).
  it('is read as its own text, led by the status, temperature included', () => {
    renderTile(rishon);
    const link = screen.getByRole('link');
    expect(link).not.toHaveAttribute('aria-label');
    expect(link).toHaveAccessibleName(
      /^Problem: Rishon LeZion\s*Cream cakes\s*7\.1°C\s*Above 5°C since Mon 14\/09 06:15/,
    );
  });

  it('says when no logger is in the fridge', () => {
    renderTile({
      ...rishon,
      loggerId: null,
      analysis: { ...rishon.analysis, status: 'grey', latest: null, excursions: [] },
    });
    expect(screen.getByText('No logger in this fridge')).toBeInTheDocument();
  });

  it('names the error readings of a logger that has since left the fridge', () => {
    renderTile({
      ...rishon,
      loggerId: null,
      analysis: {
        ...rishon.analysis,
        status: 'amber',
        latest: null,
        excursions: [],
        errorReadings: 4,
      },
    });
    expect(screen.getByText('4 error readings')).toBeInTheDocument();
  });
});

describe('FridgeRow', () => {
  it('is read as its own text, led by the status, temperature included', () => {
    render(
      <MemoryRouter>
        <FridgeRow
          fridge={{
            ...rishon,
            branch: 'Haifa',
            name: 'Dairy',
            analysis: { ...rishon.analysis, status: 'green', latest: { ts: 't', tempC: 3.5 } },
          }}
        />
      </MemoryRouter>,
    );
    const link = screen.getByRole('link');
    expect(link).not.toHaveAttribute('aria-label');
    expect(link).toHaveAccessibleName(/^OK: Haifa\s*Dairy\s*3\.5°C/);
  });
});
