import { useMutation, useQuery } from '@tanstack/react-query';
import { type DragEvent, useState } from 'react';
import { Link } from 'react-router';
import { plural } from '../../../shared/format.ts';
import type { Unit, UploadFileInput, UploadResult } from '../../../shared/types.ts';
import { primaryButtonClass, tapTargetClass, textLinkClass } from '../../components/controls.ts';
import { ErrorMessage } from '../../components/PageState.tsx';
import { api } from '../../lib/api.ts';
import { usePageTitle } from '../../lib/usePageTitle.ts';
import { queries } from '../../lib/queries.ts';
import { FilePreviewCard } from './FilePreviewCard.tsx';

const readFiles = (files: File[]): Promise<UploadFileInput[]> =>
  Promise.all(files.map(async (file) => ({ name: file.name, content: await file.text() })));

export function UploadPage() {
  usePageTitle('Upload');
  const settings = useQuery(queries.settings());
  const [files, setFiles] = useState<UploadFileInput[]>([]);
  // The last preview or save stays on screen while the next one runs.
  const [result, setResult] = useState<UploadResult | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const preview = useMutation({
    mutationFn: (next: UploadFileInput[]) => api.upload(next, true),
    onSuccess: setResult,
    meta: { invalidates: false },
  });
  const save = useMutation({
    mutationFn: (next: UploadFileInput[]) => api.upload(next, false),
    onSuccess: setResult,
  });
  // The unit is a logger setting, so the files are read again with it.
  const useUnit = useMutation({
    mutationFn: ({ loggerId, unit }: { loggerId: string; unit: Unit }) =>
      api.saveLogger(loggerId, unit),
    onSuccess: () => preview.mutate(files),
  });
  const isBusy = preview.isPending || save.isPending || useUnit.isPending;
  const error = preview.error ?? save.error ?? useUnit.error;

  const show = (next: UploadFileInput[]) => {
    setFiles(next);
    save.reset();
    preview.mutate(next);
  };

  // Files chosen later join the ones already chosen; a file with the same name replaces its
  // older copy, so a corrected file can be chosen again.
  const choose = async (chosen: File[]) => {
    if (chosen.length === 0) {
      return;
    }
    const added = await readFiles(chosen);
    show([...files.filter((file) => !added.some((next) => next.name === file.name)), ...added]);
  };

  const clear = () => {
    setFiles([]);
    setResult(null);
    preview.reset();
    save.reset();
  };

  const drop = (event: DragEvent) => {
    event.preventDefault();
    setIsDragging(false);
    void choose([...event.dataTransfer.files]);
  };

  const readFilesAgain = () => preview.mutate(files);

  const pickLogger = (index: number, loggerId: string) =>
    show(files.map((file, i) => (i === index ? { ...file, loggerId } : file)));

  const previews = result?.files ?? [];
  // Files without a logger are not saved, so their readings don't count.
  const totalNew = previews
    .filter((preview) => preview.loggerId !== null)
    .reduce((sum, preview) => sum + preview.newReadingCount, 0);
  const totalSaved = previews.reduce((sum, preview) => sum + preview.savedCount, 0);
  // Until every file has a logger, counts of new readings mean nothing to Summer. A file with
  // no readings has nothing to save, so it doesn't need one.
  const waitingForLogger = previews.filter(
    (preview) => preview.readingCount > 0 && preview.loggerId === null,
  ).length;
  const nothingFound = previews.every((preview) => preview.readingCount === 0);
  // Readings that clash with saved ones are not new either, but they are not "already saved".
  const allAlreadySaved = previews.every((preview) => preview.differentCount === 0);
  const fileCount = plural(previews.length, 'file');
  // Summer knows fridges, not logger IDs, so each choice says where the logger is now.
  const loggerOptions =
    settings.data?.loggers.map((logger) => {
      const fridge = settings.data?.fridges.find((candidate) => candidate.id === logger.fridgeId);
      return {
        id: logger.id,
        label: `${logger.id} · ${fridge ? `${fridge.branch} ${fridge.name}` : 'not in a fridge'}`,
      };
    }) ?? [];

  return (
    <div className="space-y-4 pb-16">
      <h1 className="text-2xl font-bold tracking-tight">Upload logger files</h1>

      <label
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={drop}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center shadow-sm transition ${
          isDragging
            ? 'border-slate-900 bg-white'
            : 'border-slate-300 bg-white hover:border-slate-400'
        }`}
      >
        <span className="grid size-11 place-items-center rounded-2xl bg-slate-900 text-white">
          <svg
            viewBox="0 0 24 24"
            className="size-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden
          >
            <path d="M12 16V5M8 8.5 12 4.5 16 8.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M5 16.5V19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2.5" strokeLinecap="round" />
          </svg>
        </span>
        <span className="mt-3 font-semibold">Choose files</span>
        <span className="mt-1 text-sm text-slate-600">
          or drop them here. Several at once is fine (.csv, .txt)
        </span>
        <input
          type="file"
          multiple
          accept=".csv,.txt,text/csv,text/plain"
          className="sr-only"
          onChange={(event) => {
            void choose([...(event.target.files ?? [])]);
            // Otherwise choosing the same file again does nothing.
            event.target.value = '';
          }}
        />
      </label>

      {error && <ErrorMessage message={error.message} />}
      {isBusy && (
        <p role="status" className="text-sm text-slate-600">
          Reading files…
        </p>
      )}

      {result && (
        <>
          {result.saved ? (
            <p
              role="status"
              className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950"
            >
              Saved {plural(totalSaved, 'new reading')} from {fileCount}.{' '}
              <Link to="/" className={textLinkClass}>
                See all fridges
              </Link>
            </p>
          ) : (
            <div className="flex flex-wrap items-start justify-between gap-2">
              {waitingForLogger > 0 ? (
                <p role="status" className="text-sm font-medium text-slate-800">
                  {waitingForLogger === 1
                    ? 'Choose a logger for the file marked below.'
                    : `Choose a logger for the ${waitingForLogger} files marked below.`}
                </p>
              ) : nothingFound ? (
                <p role="status" className="text-sm font-medium text-slate-800">
                  Nothing to save: no readings were found. Are these logger files?
                </p>
              ) : (
                <p role="status" className="text-sm text-slate-600">
                  {fileCount} · {plural(totalNew, 'new reading')}. Nothing is saved until you press
                  Save.
                  {totalNew === 0 && !isBusy && (
                    <span className="mt-1 block font-medium text-slate-800">
                      {allAlreadySaved
                        ? 'Nothing new to save: these readings are already saved.'
                        : 'Nothing new to save: check the files marked below.'}
                    </span>
                  )}
                </p>
              )}
              <button
                type="button"
                onClick={clear}
                className={`${tapTargetClass} rounded-lg px-2 py-1 text-sm font-medium text-sky-700 hover:bg-sky-50`}
              >
                Clear
              </button>
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            {previews.map((preview, index) => (
              <FilePreviewCard
                key={`${preview.fileName}-${index}`}
                preview={preview}
                loggers={loggerOptions}
                onPickLogger={(loggerId) => pickLogger(index, loggerId)}
                pickedLoggerId={files[index]?.loggerId}
                onUseUnit={(loggerId, unit) => useUnit.mutate({ loggerId, unit })}
                assign={{
                  fridges: settings.data?.fridges ?? [],
                  isNewLogger:
                    settings.data !== undefined &&
                    !settings.data.loggers.some((logger) => logger.id === preview.loggerId),
                  onDone: readFilesAgain,
                }}
                saved={result.saved}
              />
            ))}
          </div>

          {!result.saved && (
            <div className="fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] border-t border-slate-200 bg-white/95 p-3 backdrop-blur md:static md:border-0 md:bg-transparent md:p-0">
              <button
                onClick={() => save.mutate(files)}
                // Saving the ready files alone would leave the other one behind unnoticed (SPEC §3.1).
                disabled={isBusy || totalNew === 0 || waitingForLogger > 0}
                className={`${primaryButtonClass} w-full py-3 md:w-auto`}
              >
                {waitingForLogger > 0
                  ? 'Choose a logger to save'
                  : `Save ${plural(totalNew, 'new reading')}`}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
