// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { PeriodPicker } from './PeriodPicker.tsx';

function Url() {
  return <p data-testid="url">{useLocation().search}</p>;
}

function renderPicker(path = '/?branch=Haifa') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <PeriodPicker period={{ from: '2026-09-14', to: '2026-09-20' }} />
      <Url />
    </MemoryRouter>,
  );
}

describe('PeriodPicker', () => {
  it('shows the dates as one line, with the inputs one tap away', async () => {
    const user = userEvent.setup();
    renderPicker();

    expect(screen.getByText('Mon 14/09 – Sun 20/09')).toBeInTheDocument();
    expect(screen.queryByLabelText('From')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Change dates' }));

    expect(screen.getByLabelText('From')).toHaveValue('2026-09-14');
    expect(screen.getByLabelText('To')).toHaveValue('2026-09-20');
  });

  it('puts the chosen dates in the URL and keeps the other filters', async () => {
    const user = userEvent.setup();
    renderPicker();

    await user.click(screen.getByRole('button', { name: 'Change dates' }));
    await user.clear(screen.getByLabelText('From'));
    await user.type(screen.getByLabelText('From'), '2026-09-01');
    await user.click(screen.getByRole('button', { name: 'Show' }));

    expect(screen.getByTestId('url')).toHaveTextContent(
      '?branch=Haifa&from=2026-09-01&to=2026-09-20',
    );
    expect(screen.queryByLabelText('From')).not.toBeInTheDocument();
  });

  it('refuses more than a year before changing the URL, and says why', async () => {
    const user = userEvent.setup();
    renderPicker();

    await user.click(screen.getByRole('button', { name: 'Change dates' }));
    await user.clear(screen.getByLabelText('From'));
    await user.type(screen.getByLabelText('From'), '2025-01-01');
    await user.click(screen.getByRole('button', { name: 'Show' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Choose at most 366 days');
    expect(screen.getByTestId('url')).toHaveTextContent('?branch=Haifa');
    expect(screen.getByLabelText('From')).toBeInTheDocument();
  });

  it('offers the last 7 days again when dates were chosen, keeping the other filters', async () => {
    const user = userEvent.setup();
    renderPicker('/?from=2026-09-01&to=2026-09-07&branch=Haifa');

    await user.click(screen.getByRole('button', { name: 'Back to last 7 days' }));

    expect(screen.getByTestId('url')).toHaveTextContent('?branch=Haifa');
  });

  it('has nothing to go back to on the last 7 days', () => {
    renderPicker();
    expect(screen.queryByRole('button', { name: 'Back to last 7 days' })).not.toBeInTheDocument();
  });
});
