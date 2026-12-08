// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { FilePreview } from '../../../shared/types.ts';
import { renderWithClient } from '../../test/render.tsx';
import { FilePreviewCard } from './FilePreviewCard.tsx';

const jerusalem: FilePreview = {
  fileName: 'TL-0512_2026-09-14.csv',
  loggerId: 'TL-0512',
  unit: 'C',
  unitSource: 'settings',
  fridges: [{ id: 1, branch: 'Jerusalem', name: 'Dairy' }],
  readingCount: 663,
  newReadingCount: 663,
  savedCount: 0,
  first: '2026-09-14T00:00:00',
  last: '2026-09-20T23:45:00',
  problems: ['1 duplicate row skipped', 'No data for 2 h 15 m from Mon 14/09 06:15'],
  suggestedUnit: null,
  differentCount: 0,
};

describe('FilePreviewCard', () => {
  it('titles each file with a level-2 heading, under the page title', () => {
    render(<FilePreviewCard preview={jerusalem} loggers={[]} onPickLogger={() => {}} />);
    expect(
      screen.getByRole('heading', { level: 2, name: 'TL-0512_2026-09-14.csv' }),
    ).toBeInTheDocument();
  });

  it('shows what was detected in the file', () => {
    render(<FilePreviewCard preview={jerusalem} loggers={[]} onPickLogger={() => {}} />);
    expect(screen.getByText('TL-0512_2026-09-14.csv')).toBeInTheDocument();
    expect(screen.getByText('TL-0512')).toBeInTheDocument();
    expect(screen.getByText('Jerusalem · Dairy')).toBeInTheDocument();
    expect(screen.getByText('°C')).toBeInTheDocument();
    expect(screen.getByText(/663 readings/)).toBeInTheDocument();
    expect(screen.getByText('No data for 2 h 15 m from Mon 14/09 06:15')).toBeInTheDocument();
  });

  it('says "1 reading", and one time when the file has one reading', () => {
    render(
      <FilePreviewCard
        preview={{
          ...jerusalem,
          readingCount: 1,
          newReadingCount: 1,
          first: '2026-09-21T00:00:00',
          last: '2026-09-21T00:00:00',
          problems: [],
        }}
        loggers={[]}
        onPickLogger={() => {}}
      />,
    );
    expect(screen.getByText('1 reading · 1 new')).toBeInTheDocument();
    expect(screen.getByText('Mon 21/09 00:00')).toBeInTheDocument();
  });

  it('lets Summer pick the logger when the file does not say', async () => {
    const onPickLogger = vi.fn();
    render(
      <FilePreviewCard
        preview={{ ...jerusalem, fileName: 'export (3).csv', loggerId: null, fridges: [] }}
        loggers={[
          { id: 'TL-0512', label: 'TL-0512 · Haifa Dairy' },
          { id: 'TL-0702', label: 'TL-0702 · not in a fridge' },
        ]}
        onPickLogger={onPickLogger}
      />,
    );

    await userEvent.selectOptions(screen.getByLabelText('Logger'), 'TL-0702');

    expect(onPickLogger).toHaveBeenCalledWith('TL-0702');
  });

  it('shows how many readings were saved after saving', () => {
    render(
      <FilePreviewCard
        preview={{ ...jerusalem, savedCount: 663 }}
        loggers={[]}
        onPickLogger={() => {}}
        saved
      />,
    );
    expect(screen.getByText(/663 saved/)).toBeInTheDocument();
  });

  it('offers to switch the logger to the unit its values look like', async () => {
    const onUseUnit = vi.fn();
    render(
      <FilePreviewCard
        preview={{
          ...jerusalem,
          loggerId: 'TL-0231',
          problems: ['Values look like °F, but this logger is set to °C'],
          suggestedUnit: 'F',
        }}
        loggers={[]}
        onPickLogger={() => {}}
        onUseUnit={onUseUnit}
      />,
    );

    await userEvent.setup().click(screen.getByRole('button', { name: 'Use °F for TL-0231' }));

    expect(onUseUnit).toHaveBeenCalledWith('TL-0231', 'F');
  });

  it('offers no unit switch when the unit fits', () => {
    render(
      <FilePreviewCard
        preview={jerusalem}
        loggers={[]}
        onPickLogger={() => {}}
        onUseUnit={() => {}}
      />,
    );
    expect(screen.queryByRole('button', { name: /^Use °/ })).not.toBeInTheDocument();
  });

  describe('a logger that is not in the list yet', () => {
    const unknown: FilePreview = { ...jerusalem, fileName: 'export.csv', loggerId: null };

    it('lets Summer type it, in any spelling the file might use', async () => {
      const user = userEvent.setup();
      const onPickLogger = vi.fn();
      render(
        <FilePreviewCard
          preview={unknown}
          loggers={[]}
          onPickLogger={onPickLogger}
          pickedLoggerId=""
        />,
      );

      await user.selectOptions(screen.getByLabelText('Logger'), 'New logger…');
      await user.type(screen.getByLabelText('New logger ID'), 'tl 0900');
      await user.click(screen.getByRole('button', { name: 'Use this logger' }));

      expect(onPickLogger).toHaveBeenCalledWith('TL-0900');
    });

    it('says what an ID looks like when the typed one is not one', async () => {
      const user = userEvent.setup();
      const onPickLogger = vi.fn();
      render(
        <FilePreviewCard
          preview={unknown}
          loggers={[]}
          onPickLogger={onPickLogger}
          pickedLoggerId=""
        />,
      );

      await user.selectOptions(screen.getByLabelText('Logger'), 'New logger…');
      await user.type(screen.getByLabelText('New logger ID'), 'fridge 3');
      await user.click(screen.getByRole('button', { name: 'Use this logger' }));

      expect(screen.getByRole('alert')).toHaveTextContent('Logger IDs look like TL-0512');
      expect(onPickLogger).not.toHaveBeenCalled();
    });

    it('keeps showing the logger she typed, marked as new', () => {
      render(
        <FilePreviewCard
          preview={unknown}
          loggers={[{ id: 'TL-0512', label: 'TL-0512 · Jerusalem Dairy' }]}
          onPickLogger={() => {}}
          pickedLoggerId="TL-0900"
        />,
      );

      expect(screen.getByLabelText('Logger')).toHaveDisplayValue('TL-0900 · new logger');
    });
  });

  describe('a logger that is in no fridge for these dates', () => {
    const loose: FilePreview = { ...jerusalem, fridges: [] };
    const assign = { fridges: [], isNewLogger: true, onDone: () => {} };

    it('offers to put it in a fridge', () => {
      renderWithClient(
        <FilePreviewCard preview={loose} loggers={[]} onPickLogger={() => {}} assign={assign} />,
      );
      expect(screen.getByRole('button', { name: 'Put TL-0512 in this fridge' })).toBeVisible();
    });

    it('does not offer it for a file that is already saved', () => {
      renderWithClient(
        <FilePreviewCard
          preview={loose}
          loggers={[]}
          onPickLogger={() => {}}
          assign={assign}
          saved
        />,
      );
      expect(screen.queryByRole('button', { name: /in this fridge/ })).not.toBeInTheDocument();
    });

    it('does not offer it when the logger is already in a fridge', () => {
      renderWithClient(
        <FilePreviewCard
          preview={jerusalem}
          loggers={[]}
          onPickLogger={() => {}}
          assign={assign}
        />,
      );
      expect(screen.queryByRole('button', { name: /in this fridge/ })).not.toBeInTheDocument();
    });
  });
});
