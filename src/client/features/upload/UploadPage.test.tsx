// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import type { FilePreview } from '../../../shared/types.ts';
import { api } from '../../lib/api.ts';
import { renderWithClient } from '../../test/render.tsx';
import { UploadPage } from './UploadPage.tsx';

vi.mock('../../lib/api.ts', () => ({
  api: {
    settings: vi.fn(),
    upload: vi.fn(),
    saveLogger: vi.fn(),
    createFridge: vi.fn(),
    assignLogger: vi.fn(),
  },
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
  differentCount: 0,
});

describe('UploadPage', () => {
  it('says "1 new reading" in the summary and on the Save button', async () => {
    const user = userEvent.setup();
    vi.mocked(api.settings).mockResolvedValue({ fridges: [], loggers: [] });
    vi.mocked(api.upload).mockResolvedValue({ saved: false, files: [haifa('F')] });
    renderWithClient(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await user.upload(screen.getByLabelText(/Choose files/), new File(['x'], 'haifa dairy.csv'));

    expect(
      await screen.findByText('1 file · 1 new reading. Nothing is saved until you press Save.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save 1 new reading' })).toBeEnabled();
    // So a screen reader says what the files turned out to be without being asked to look.
    expect(screen.getByRole('status')).toHaveTextContent('1 file · 1 new reading');
  });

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

  describe('choosing files more than once', () => {
    // A file named "saved…" is already in the database; any other file is all new.
    const previewOf = (name: string): FilePreview => ({
      ...haifa('F'),
      fileName: name,
      loggerId: name.startsWith('saved') ? 'TL-0232' : 'TL-0711',
      problems: [],
      newReadingCount: name.startsWith('saved') ? 0 : 672,
      readingCount: 672,
    });

    beforeEach(() => {
      vi.mocked(api.settings).mockResolvedValue({ fridges: [], loggers: [] });
      vi.mocked(api.upload).mockImplementation(async (files) => ({
        saved: false,
        files: files.map((file) => previewOf(file.name)),
      }));
    });

    const renderPage = () =>
      renderWithClient(
        <MemoryRouter>
          <UploadPage />
        </MemoryRouter>,
      );

    it('adds files chosen later to the ones already chosen', async () => {
      const user = userEvent.setup();
      renderPage();
      const input = screen.getByLabelText(/Choose files/);

      await user.upload(input, new File(['a'], 'eilat.csv'));
      expect(await screen.findByRole('button', { name: 'Save 672 new readings' })).toBeEnabled();
      await user.upload(input, new File(['b'], 'saved.csv'));

      expect(await screen.findByText('saved.csv')).toBeInTheDocument();
      expect(screen.getByText('eilat.csv')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Save 672 new readings' })).toBeEnabled();
      expect(input).toHaveValue('');
      // Each card already shows its own problems, so the summary doesn't count them.
      expect(
        screen.getByText('2 files · 672 new readings. Nothing is saved until you press Save.'),
      ).toBeInTheDocument();
    });

    it('says so when every reading is already saved', async () => {
      const user = userEvent.setup();
      renderPage();

      await user.upload(screen.getByLabelText(/Choose files/), new File(['b'], 'saved.csv'));

      expect(
        await screen.findByText('Nothing new to save: these readings are already saved.'),
      ).toBeInTheDocument();
      expect(screen.getByText('Already saved')).toBeInTheDocument();
    });

    it('does not call readings that clash with saved ones "already saved"', async () => {
      const user = userEvent.setup();
      vi.mocked(api.upload).mockResolvedValue({
        saved: false,
        files: [
          { ...previewOf('saved.csv'), differentCount: 672, problems: ['672 readings differ'] },
        ],
      });
      renderPage();

      await user.upload(screen.getByLabelText(/Choose files/), new File(['b'], 'saved.csv'));

      expect(
        await screen.findByText('Nothing new to save: check the files marked below.'),
      ).toBeInTheDocument();
      expect(screen.queryByText('Already saved')).not.toBeInTheDocument();
      expect(screen.queryByText(/these readings are already saved/)).not.toBeInTheDocument();
    });

    describe('a file with no readings (not a logger file)', () => {
      const noReadings = (loggerId: string | null): FilePreview => ({
        ...previewOf('Dim_Os.csv'),
        loggerId,
        fridges: [],
        readingCount: 0,
        newReadingCount: 0,
        first: null,
        last: null,
        problems: ['No readings found in this file'],
      });

      it('says nothing was found, not that the readings are already saved', async () => {
        const user = userEvent.setup();
        vi.mocked(api.upload).mockResolvedValue({ saved: false, files: [noReadings('TL-0417')] });
        renderPage();

        await user.upload(screen.getByLabelText(/Choose files/), new File(['x'], 'Dim_Os.csv'));

        expect(
          await screen.findByText(
            'Nothing to save: no readings were found. Are these logger files?',
          ),
        ).toBeInTheDocument();
        expect(screen.queryByText(/already saved/)).not.toBeInTheDocument();
      });

      it('does not ask for a logger, since there is nothing to save under it', async () => {
        const user = userEvent.setup();
        vi.mocked(api.upload).mockResolvedValue({ saved: false, files: [noReadings(null)] });
        renderPage();

        await user.upload(screen.getByLabelText(/Choose files/), new File(['x'], 'Dim_Os.csv'));

        expect(
          await screen.findByText(
            'Nothing to save: no readings were found. Are these logger files?',
          ),
        ).toBeInTheDocument();
        expect(screen.queryByText(/Choose a logger/)).not.toBeInTheDocument();
        expect(screen.queryByLabelText('Logger')).not.toBeInTheDocument();
      });
    });

    it('asks for the logger before saying what will be saved', async () => {
      const user = userEvent.setup();
      vi.mocked(api.upload).mockResolvedValue({
        saved: false,
        files: [
          {
            ...previewOf('export (7).csv'),
            loggerId: null,
            fridges: [],
            problems: ['Logger not found in the file: choose one'],
          },
        ],
      });
      renderPage();

      await user.upload(screen.getByLabelText(/Choose files/), new File(['b'], 'export (7).csv'));

      expect(
        await screen.findByText('Choose a logger for the file marked below.'),
      ).toBeInTheDocument();
      expect(screen.queryByText(/new readings ·/)).not.toBeInTheDocument();
      expect(screen.queryByText(/Nothing new to save/)).not.toBeInTheDocument();
      // The card says 672 readings, so a disabled "Save 0 new readings" would contradict it.
      expect(screen.getByRole('button', { name: 'Choose a logger to save' })).toBeDisabled();
      expect(screen.queryByRole('button', { name: /^Save 0/ })).not.toBeInTheDocument();
    });

    it('saves nothing until every file has a logger, even when another file is ready', async () => {
      const user = userEvent.setup();
      vi.mocked(api.upload).mockResolvedValue({
        saved: false,
        files: [
          previewOf('haifa dairy.csv'),
          {
            ...previewOf('export (7).csv'),
            loggerId: null,
            fridges: [],
            problems: ['Logger not found in the file: choose one'],
          },
        ],
      });
      renderPage();

      await user.upload(screen.getByLabelText(/Choose files/), [
        new File(['a'], 'haifa dairy.csv'),
        new File(['b'], 'export (7).csv'),
      ]);

      expect(
        await screen.findByText('Choose a logger for the file marked below.'),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Choose a logger to save' })).toBeDisabled();
      expect(screen.queryByRole('button', { name: /^Save \d/ })).not.toBeInTheDocument();
    });

    it('starts over with Clear', async () => {
      const user = userEvent.setup();
      renderPage();

      await user.upload(screen.getByLabelText(/Choose files/), new File(['a'], 'eilat.csv'));
      await user.click(await screen.findByRole('button', { name: 'Clear' }));

      expect(screen.queryByText('eilat.csv')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Save/ })).not.toBeInTheDocument();
    });
  });

  it('names the fridge of each logger in the list, since Summer thinks in fridges', async () => {
    const user = userEvent.setup();
    vi.mocked(api.settings).mockResolvedValue({
      fridges: [{ id: 1, branch: 'Haifa', name: 'Dairy', loggerId: 'TL-0512' }],
      loggers: [
        { id: 'TL-0512', unit: 'C', fridgeId: 1 },
        { id: 'TL-0702', unit: 'C', fridgeId: null },
      ],
    });
    vi.mocked(api.upload).mockResolvedValue({
      saved: false,
      files: [{ ...haifa('C'), loggerId: null, fridges: [], problems: [] }],
    });
    renderWithClient(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await user.upload(screen.getByLabelText(/Choose files/), new File(['x'], 'export (3).csv'));

    expect(
      await screen.findByRole('option', { name: 'TL-0512 · Haifa Dairy' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'TL-0702 · not in a fridge' })).toBeInTheDocument();
  });

  it('lets Summer change the logger she picked for a file that does not name one', async () => {
    const user = userEvent.setup();
    vi.mocked(api.settings).mockResolvedValue({
      fridges: [],
      loggers: [
        { id: 'TL-0512', unit: 'C', fridgeId: 1 },
        { id: 'TL-0702', unit: 'C', fridgeId: 2 },
      ],
    });
    vi.mocked(api.upload).mockImplementation(async (files) => ({
      saved: false,
      files: files.map((file) => ({
        ...haifa('C'),
        fileName: file.name,
        loggerId: file.loggerId ?? null,
        problems: [],
        suggestedUnit: null,
      })),
    }));
    renderWithClient(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await user.upload(screen.getByLabelText(/Choose files/), new File(['x'], 'export (3).csv'));
    await user.selectOptions(await screen.findByLabelText('Logger'), 'TL-0512');
    await screen.findByDisplayValue(/^TL-0512/);
    await user.selectOptions(screen.getByLabelText('Logger'), 'TL-0702');

    expect(await screen.findByDisplayValue(/^TL-0702/)).toBeInTheDocument();
    expect(vi.mocked(api.upload).mock.lastCall?.[0][0].loggerId).toBe('TL-0702');
  });

  it('puts a logger that is in no fridge into one from the preview, then reads the files again', async () => {
    const user = userEvent.setup();
    const loose: FilePreview = { ...haifa('C'), loggerId: 'TL-0900', fridges: [], problems: [] };
    vi.mocked(api.settings).mockResolvedValue({
      fridges: [{ id: 4, branch: 'Haifa', name: 'Dairy', loggerId: null }],
      loggers: [],
    });
    vi.mocked(api.upload)
      .mockResolvedValueOnce({ saved: false, files: [loose] })
      .mockResolvedValue({
        saved: false,
        files: [{ ...loose, fridges: [{ id: 4, branch: 'Haifa', name: 'Dairy' }] }],
      });
    vi.mocked(api.saveLogger).mockResolvedValue(undefined);
    vi.mocked(api.assignLogger).mockResolvedValue({} as never);
    renderWithClient(
      <MemoryRouter>
        <UploadPage />
      </MemoryRouter>,
    );

    await user.upload(screen.getByLabelText(/Choose files/), new File(['x'], 'haifa dairy.csv'));
    await user.type(await screen.findByLabelText('Branch'), 'Haifa');
    await user.type(screen.getByLabelText('Fridge'), 'Dairy');
    await user.click(screen.getByRole('button', { name: 'Put TL-0900 in this fridge' }));

    expect(await screen.findByText('Haifa · Dairy')).toBeInTheDocument();
    expect(api.assignLogger).toHaveBeenCalledWith('TL-0900', 4, '2026-09-14T00:00:00');
    expect(api.upload).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: /in this fridge/ })).not.toBeInTheDocument();
  });
});
