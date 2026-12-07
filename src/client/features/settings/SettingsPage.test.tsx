// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { SettingsData } from '../../../shared/types.ts';
import { api } from '../../lib/api.ts';
import { renderWithClient } from '../../test/render.tsx';
import { SettingsPage } from './SettingsPage.tsx';

vi.mock('../../lib/api.ts', () => ({ api: { settings: vi.fn(), saveLogger: vi.fn() } }));

const settings = (unit: 'C' | 'F'): SettingsData => ({
  fridges: [{ id: 1, branch: 'Haifa', name: 'Dairy', limitC: 5, loggerId: 'TL-0231' }],
  loggers: [{ id: 'TL-0231', unit, fridgeId: 1 }],
});

describe('SettingsPage', () => {
  it('saves a logger unit and loads the settings again', async () => {
    const user = userEvent.setup();
    vi.mocked(api.settings).mockResolvedValueOnce(settings('C')).mockResolvedValue(settings('F'));
    vi.mocked(api.saveLogger).mockResolvedValue(undefined);
    renderWithClient(<SettingsPage />);

    await user.selectOptions(await screen.findByLabelText('Unit for TL-0231'), 'F');

    expect(api.saveLogger).toHaveBeenCalledWith('TL-0231', 'F');
    expect(await screen.findByDisplayValue('°F')).toBeInTheDocument();
    await waitFor(() => expect(api.settings).toHaveBeenCalledTimes(2));
  });

  it('says so when a save fails', async () => {
    const user = userEvent.setup();
    vi.mocked(api.settings).mockResolvedValue(settings('C'));
    vi.mocked(api.saveLogger).mockRejectedValue(new Error('Logger not found'));
    renderWithClient(<SettingsPage />);

    await user.selectOptions(await screen.findByLabelText('Unit for TL-0231'), 'F');

    expect(await screen.findByRole('alert')).toHaveTextContent('Logger not found');
  });
});
