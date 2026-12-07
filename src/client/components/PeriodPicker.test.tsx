// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { PeriodPicker } from './PeriodPicker.tsx';

function Url() {
  return <p data-testid="url">{useLocation().search}</p>;
}

function renderPicker() {
  render(
    <MemoryRouter initialEntries={['/?branch=Haifa']}>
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
});
