// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { SettingsData } from '../../../shared/types.ts';
import { api } from '../../lib/api.ts';
import { renderWithClient } from '../../test/render.tsx';
import { SettingsPage } from './SettingsPage.tsx';

vi.mock('../../lib/api.ts', () => ({
  api: { settings: vi.fn(), deleteFridge: vi.fn(), updateFridge: vi.fn() },
}));

const settings = (unit: 'C' | 'F'): SettingsData => ({
  fridges: [{ id: 1, branch: 'Haifa', name: 'Dairy', limitC: 5, loggerId: 'TL-0231' }],
  loggers: [{ id: 'TL-0231', unit, fridgeId: 1 }],
});

describe('SettingsPage', () => {
  it('is only about fridges: no logger units, no logger moves', async () => {
    vi.mocked(api.settings).mockResolvedValue(settings('C'));
    renderWithClient(<SettingsPage />);

    expect(await screen.findByRole('heading', { name: 'Fridges' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Unit for TL-0231')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Loggers' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Put a logger in a fridge' }),
    ).not.toBeInTheDocument();
  });

  it('keeps Delete inside the edit form, not on every row', async () => {
    const user = userEvent.setup();
    vi.mocked(api.settings).mockResolvedValue(settings('C'));
    vi.mocked(api.deleteFridge).mockResolvedValue(undefined);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderWithClient(<SettingsPage />);

    await user.click(await screen.findByRole('button', { name: 'Edit Haifa Dairy' }));
    expect(screen.queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete this fridge' }));

    expect(window.confirm).toHaveBeenCalled();
    expect(api.deleteFridge).toHaveBeenCalledWith(1);
  });

  // The limit is the same for every fridge, so there is nothing to type, and fridges are made
  // from the upload preview, where the logger and its dates are known.
  it('has no limit field and no form to add a fridge', async () => {
    const user = userEvent.setup();
    vi.mocked(api.settings).mockResolvedValue(settings('C'));
    vi.mocked(api.updateFridge).mockResolvedValue(undefined);
    renderWithClient(<SettingsPage />);

    expect(await screen.findByText('TL-0231')).toBeInTheDocument();
    expect(screen.queryByText(/Limit/)).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Add a fridge' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit Haifa Dairy' }));
    expect(screen.queryByLabelText(/Limit/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.updateFridge).toHaveBeenCalledWith(1, { branch: 'Haifa', name: 'Dairy' });
  });

  it('announces a failed save as an alert', async () => {
    const user = userEvent.setup();
    vi.mocked(api.settings).mockResolvedValue(settings('C'));
    vi.mocked(api.updateFridge).mockRejectedValue(new Error('That already exists'));
    renderWithClient(<SettingsPage />);

    await user.click(await screen.findByRole('button', { name: 'Edit Haifa Dairy' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('That already exists');
  });

  it('shows no Delete button until a fridge is being edited', async () => {
    vi.mocked(api.settings).mockResolvedValue(settings('C'));
    renderWithClient(<SettingsPage />);

    expect(await screen.findByRole('button', { name: 'Edit Haifa Dairy' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument();
  });
});
