// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { api } from '../lib/api.ts';
import { renderWithClient } from '../test/render.tsx';
import { App } from './App.tsx';

vi.mock('../lib/api.ts', () => ({ api: { overview: vi.fn() } }));

describe('App', () => {
  it('goes back to all fridges from the Squanchy logo', async () => {
    const user = userEvent.setup();
    vi.mocked(api.overview).mockResolvedValue({ period: null, branches: [] });
    renderWithClient(
      <MemoryRouter initialEntries={['/upload']}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: 'Upload logger files' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Squanchy: all fridges' }));

    expect(await screen.findByRole('heading', { name: 'Fridges' })).toBeInTheDocument();
  });
});
