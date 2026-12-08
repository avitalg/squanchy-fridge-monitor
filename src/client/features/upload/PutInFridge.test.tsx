// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { FridgeInfo } from '../../../shared/types.ts';
import { api } from '../../lib/api.ts';
import { renderWithClient } from '../../test/render.tsx';
import { PutInFridge } from './PutInFridge.tsx';

vi.mock('../../lib/api.ts', () => ({
  api: { createFridge: vi.fn(), assignLogger: vi.fn(), saveLogger: vi.fn() },
}));

const fridge = (id: number, branch: string, name: string): FridgeInfo => ({
  id,
  branch,
  name,
  limitC: 5,
  loggerId: null,
});
const fridges = [
  fridge(1, 'Tel Aviv', 'Walk-in'),
  fridge(2, 'Tel Aviv', 'Display'),
  fridge(3, 'Haifa', 'Dairy'),
];
const START = '2026-09-14T06:00:00';

function renderForm(props: Partial<Parameters<typeof PutInFridge>[0]> = {}) {
  const onDone = vi.fn();
  renderWithClient(
    <PutInFridge
      loggerId="TL-0900"
      unit="C"
      isNewLogger={false}
      start={START}
      fridges={fridges}
      onDone={onDone}
      {...props}
    />,
  );
  return onDone;
}

beforeEach(() => {
  vi.mocked(api.createFridge).mockReset();
  vi.mocked(api.assignLogger)
    .mockReset()
    .mockResolvedValue({} as never);
  vi.mocked(api.saveLogger).mockReset().mockResolvedValue(undefined);
});

const optionsOf = (input: HTMLElement) =>
  [...document.querySelectorAll(`#${input.getAttribute('list')} option`)].map((o) =>
    o.getAttribute('value'),
  );

describe('PutInFridge', () => {
  it('suggests the branches we have, and the fridges of the branch typed', async () => {
    const user = userEvent.setup();
    renderForm();

    const branch = screen.getByLabelText('Branch');
    expect(optionsOf(branch)).toEqual(['Tel Aviv', 'Haifa']);
    await user.type(branch, 'tel aviv');
    expect(optionsOf(screen.getByLabelText('Fridge'))).toEqual(['Walk-in', 'Display']);
  });

  it('puts the logger in a fridge we have, from the first reading, without making a copy', async () => {
    const user = userEvent.setup();
    const onDone = renderForm();

    // Typed the way a branch manager would: the case differs from the saved name.
    await user.type(screen.getByLabelText('Branch'), 'tel aviv');
    await user.type(screen.getByLabelText('Fridge'), 'display');
    await user.click(screen.getByRole('button', { name: 'Put TL-0900 in this fridge' }));

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(api.createFridge).not.toHaveBeenCalled();
    expect(api.assignLogger).toHaveBeenCalledWith('TL-0900', 2, START);
  });

  it('makes a new branch and fridge when the typed ones do not exist', async () => {
    const user = userEvent.setup();
    vi.mocked(api.createFridge).mockResolvedValue(fridge(9, 'Beersheba', 'Display'));
    const onDone = renderForm();

    await user.type(screen.getByLabelText('Branch'), 'Beersheba');
    await user.type(screen.getByLabelText('Fridge'), 'Display');
    expect(screen.getByText('A new fridge will be made: Beersheba · Display')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Put TL-0900 in this fridge' }));

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(api.createFridge).toHaveBeenCalledWith({
      branch: 'Beersheba',
      name: 'Display',
      limitC: 5,
    });
    expect(api.assignLogger).toHaveBeenCalledWith('TL-0900', 9, START);
  });

  it('keeps the unit Summer sees when the logger is new, so a guess is not lost', async () => {
    const user = userEvent.setup();
    const onDone = renderForm({ isNewLogger: true, unit: 'F' });

    await user.type(screen.getByLabelText('Branch'), 'Haifa');
    await user.type(screen.getByLabelText('Fridge'), 'Dairy');
    await user.click(screen.getByRole('button', { name: 'Put TL-0900 in this fridge' }));

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(api.saveLogger).toHaveBeenCalledWith('TL-0900', 'F');
  });

  it('leaves the unit of a logger we know alone', async () => {
    const user = userEvent.setup();
    const onDone = renderForm({ isNewLogger: false, unit: 'F' });

    await user.type(screen.getByLabelText('Branch'), 'Haifa');
    await user.type(screen.getByLabelText('Fridge'), 'Dairy');
    await user.click(screen.getByRole('button', { name: 'Put TL-0900 in this fridge' }));

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(api.saveLogger).not.toHaveBeenCalled();
  });

  it('says what went wrong and stays open', async () => {
    const user = userEvent.setup();
    vi.mocked(api.assignLogger).mockRejectedValue(new Error('TL-0900 already has a later move'));
    const onDone = renderForm();

    await user.type(screen.getByLabelText('Branch'), 'Haifa');
    await user.type(screen.getByLabelText('Fridge'), 'Dairy');
    await user.click(screen.getByRole('button', { name: 'Put TL-0900 in this fridge' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('TL-0900 already has a later move');
    expect(onDone).not.toHaveBeenCalled();
  });
});
