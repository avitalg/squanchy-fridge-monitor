// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { FilePreview } from '../../../shared/types.ts';
import { api } from '../../lib/api.ts';
import { renderWithClient } from '../../test/render.tsx';
import { UploadPage } from './UploadPage.tsx';

vi.mock('../../lib/api.ts', () => ({
  api: { settings: vi.fn(), upload: vi.fn(), saveLogger: vi.fn() },
}));

const haifa = (unit: 'C' | 'F'): FilePreview => ({
  fileName: 'haifa dairy.csv',
  loggerId: 'TL-0231',
  unit,
  unitSource: 'settings',
  fridges: [{ id: 4, branch: 'Haifa', name: 'Dairy' }],
  readingCount: 1,
  newReadingCount: 1,
  savedCount: 0,
  first: '2026-09-14T00:00:00',
  last: '2026-09-14T00:00:00',
  problems: unit === 'C' ? ['Values look like °F, but this logger is set to °C'] : [],
  suggestedUnit: unit === 'C' ? 'F' : null,
});

describe('UploadPage', () => {
  it('switches a logger to °F from the preview and reads the file again', async () => {
    const user = userEvent.setup();
    vi.mocked(api.settings).mockResolvedValue({ fridges: [], loggers: [] });
    vi.mocked(api.upload)
      .mockResolvedValueOnce({ saved: false, files: [haifa('C')] })
      .mockResolvedValue({ saved: false, files: [haifa('F')] });
    vi.mocked(api.saveLogger).mockResolvedValue(undefined);
    renderWithClient(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    const file = new File(['Logger: TL-0231\n14/09/2026 00:00;38.6'], 'haifa dairy.csv');
    await user.upload(screen.getByLabelText(/Choose files/), file);
    await user.click(await screen.findByRole('button', { name: 'Use °F for TL-0231' }));

    expect(api.saveLogger).toHaveBeenCalledWith('TL-0231', 'F');
    expect(await screen.findByText('°F')).toBeInTheDocument();
    expect(api.upload).toHaveBeenCalledTimes(2);
    expect(vi.mocked(api.upload).mock.calls[1][1]).toBe(true);
  });
});
