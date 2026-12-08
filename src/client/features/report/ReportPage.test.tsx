// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { Analysis, Excursion, FridgeSummary, Report } from '../../../shared/types.ts';
import { BRIEF_EXCURSION_MINUTES } from '../../../server/domain/config.ts';
import { api } from '../../lib/api.ts';
import { renderWithClient } from '../../test/render.tsx';
import { ReportPage } from './ReportPage.tsx';

vi.mock('../../lib/api.ts', () => ({ api: { report: vi.fn(), settings: vi.fn() } }));

const analysis = (excursions: Excursion[], extra: Partial<Analysis> = {}): Analysis => ({
  status: 'red',
  latest: { ts: '2026-09-14T18:00:00', tempC: 4.2 },
  excursions,
  gaps: [],
  errorReadings: 0,
  trendCPerDay: null,
  isWarming: false,
  minutesAboveLimit: 0,
  ...extra,
});

const door: Excursion = {
  start: '2026-09-14T08:00:00',
  end: '2026-09-14T08:15:00',
  endReason: 'recovered',
  durationMinutes: 15,
  peakC: 9.4,
  brief: true,
};

const long: Excursion = {
  start: '2026-09-14T12:00:00',
  end: '2026-09-14T16:00:00',
  endReason: 'recovered',
  durationMinutes: 240,
  peakC: 8.1,
  brief: false,
};

function fridge(
  id: number,
  name: string,
  excursions: Excursion[],
  extra: Partial<Analysis> = {},
): FridgeSummary {
  return {
    id,
    branch: 'Tel Aviv',
    name,
    limitC: 5,
    loggerId: 'TL-0417',
    analysis: analysis(excursions, extra),
  };
}

const report: Report = {
  period: { from: '2026-09-14', to: '2026-09-20' },
  fridges: [
    fridge(1, 'Walk-in', [door, long], {
      gaps: [
        {
          start: '2026-09-14T06:15:00',
          end: '2026-09-14T08:30:00',
          minutes: 135,
        },
      ],
    }),
    fridge(2, 'Display', []),
  ],
};

const overTag = `Over ${BRIEF_EXCURSION_MINUTES} min`;
const overOption = `Over ${BRIEF_EXCURSION_MINUTES} minutes`;

function renderReport(path = '/report') {
  return renderWithClient(
    <MemoryRouter initialEntries={[path]}>
      <ReportPage />
    </MemoryRouter>,
  );
}

function articleOf(name: RegExp) {
  const article = screen.getByRole('heading', { name }).closest('article');
  if (!(article instanceof HTMLElement)) {
    throw new Error(`No article for ${name}`);
  }
  return article;
}

describe('ReportPage times filter', () => {
  beforeEach(() => {
    vi.mocked(api.report).mockResolvedValue(report);
    vi.mocked(api.settings).mockResolvedValue({ fridges: [], loggers: [] });
  });

  it('lists door openings and times over 30 minutes, and can show just one of them', async () => {
    const user = userEvent.setup();
    renderReport();

    expect(await screen.findByRole('heading', { name: /Walk-in/ })).toBeInTheDocument();
    const walkIn = within(articleOf(/Walk-in/));
    expect(walkIn.getByText('Door opening')).toBeInTheDocument();
    expect(walkIn.getByText(overTag)).toBeInTheDocument();
    expect(walkIn.getByText(/No data for/)).toBeInTheDocument();
    expect(walkIn.getByText(/1 door opening/)).toBeInTheDocument();

    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Times above the limit' }),
      overOption,
    );
    expect(walkIn.queryByText('Door opening')).not.toBeInTheDocument();
    expect(walkIn.getByText(overTag)).toBeInTheDocument();
    expect(walkIn.getByText(/No data for/)).toBeInTheDocument();
    expect(walkIn.queryByText(/door opening/)).not.toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(`Only times over ${BRIEF_EXCURSION_MINUTES} minutes`)),
    ).toBeInTheDocument();

    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Times above the limit' }),
      'Door openings',
    );
    expect(walkIn.getByText('Door opening')).toBeInTheDocument();
    expect(walkIn.queryByText(overTag)).not.toBeInTheDocument();
    expect(walkIn.getByText(/1 door opening/)).toBeInTheDocument();
    expect(walkIn.getByText(/No data for/)).toBeInTheDocument();
    expect(screen.getByText(/Only door openings/)).toBeInTheDocument();

    const display = within(articleOf(/Display/));
    expect(display.getByText(/No door openings/)).toBeInTheDocument();
  });

  it('keeps the chosen times when the report is opened again', async () => {
    renderReport('/report?times=over&branch=Tel%20Aviv');

    expect(await screen.findByRole('heading', { name: /Walk-in/ })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Times above the limit' })).toHaveValue('over');
    const walkIn = within(articleOf(/Walk-in/));
    expect(walkIn.queryByText('Door opening')).not.toBeInTheDocument();
    expect(walkIn.getByText(overTag)).toBeInTheDocument();
  });

  it('downloads a PDF of the times on screen', async () => {
    const user = userEvent.setup();
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    let file: Blob | undefined;
    let download = '';
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      file = blob as Blob;
      return 'blob:report';
    });
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click(
      this: HTMLAnchorElement,
    ) {
      download = this.download;
    });

    renderReport('/report?times=over');
    expect(await screen.findByRole('heading', { name: /Walk-in/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Download PDF' }));

    expect(download).toBe('fridge-temperatures-2026-09-14-to-2026-09-20-over-30-minutes.pdf');
    if (file === undefined) {
      throw new Error('No PDF was downloaded');
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    let text = '';
    bytes.forEach((byte) => {
      text += String.fromCharCode(byte);
    });
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('Walk-in');
    expect(text).toContain('8.1');
    expect(text).not.toContain('Door opening');
    expect(print).not.toHaveBeenCalled();
  });
});
