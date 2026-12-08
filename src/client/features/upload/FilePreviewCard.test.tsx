// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { FilePreview } from '../../../shared/types.ts';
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
});
