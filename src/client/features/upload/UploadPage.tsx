import { type DragEvent, useState } from 'react';
import { Link } from 'react-router';
import type { UploadFileInput, UploadResult } from '../../../shared/types.ts';
import { ErrorMessage } from '../../components/PageState.tsx';
import { api } from '../../lib/api.ts';
import { useApi } from '../../lib/useApi.ts';
import { FilePreviewCard } from './FilePreviewCard.tsx';

const readFiles = (files: FileList): Promise<UploadFileInput[]> =>
  Promise.all([...files].map(async (file) => ({ name: file.name, content: await file.text() })));

export function UploadPage() {
  const settings = useApi('settings', api.settings);
  const [files, setFiles] = useState<UploadFileInput[]>([]);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (next: UploadFileInput[], dryRun: boolean) => {
    setFiles(next);
    setIsBusy(true);
    setError(null);
    try {
      setResult(await api.upload(next, dryRun));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setIsBusy(false);
    }
  };

  const choose = async (list: FileList | null) => {
    if (list !== null && list.length > 0) {
      await run(await readFiles(list), true);
    }
  };

  const drop = (event: DragEvent) => {
    event.preventDefault();
    setIsDragging(false);
    void choose(event.dataTransfer.files);
  };

  const pickLogger = (index: number, loggerId: string) =>
    run(
      files.map((file, i) => (i === index ? { ...file, loggerId } : file)),
      true,
    );

  const previews = result?.files ?? [];
  // Files without a logger are not saved, so their readings don't count.
  const totalNew = previews
    .filter((preview) => preview.loggerId !== null)
    .reduce((sum, preview) => sum + preview.newReadingCount, 0);
  const totalSaved = previews.reduce((sum, preview) => sum + preview.savedCount, 0);
  const withProblems = previews.filter((preview) => preview.problems.length > 0).length;
  const loggerIds = settings.data?.loggers.map((logger) => logger.id) ?? [];

  return (
    <div className="space-y-4 pb-16">
      <h1 className="text-2xl font-bold">Upload logger files</h1>

      <label
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={drop}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition ${
          isDragging ? 'border-blue-500 bg-blue-50' : 'border-slate-300 bg-white'
        }`}
      >
        <span className="font-semibold">Choose files</span>
        <span className="text-sm text-slate-500">
          or drop them here. Several at once is fine (.csv, .txt)
        </span>
        <input
          type="file"
          multiple
          accept=".csv,.txt,text/csv,text/plain"
          className="sr-only"
          onChange={(event) => void choose(event.target.files)}
        />
      </label>

      {error && <ErrorMessage message={error} />}
      {isBusy && <p className="text-sm text-slate-500">Reading files…</p>}

      {result && (
        <>
          {result.saved ? (
            <p className="rounded-lg bg-emerald-50 p-3 text-emerald-900">
              Saved {totalSaved} new readings from {previews.length} files.{' '}
              <Link to="/" className="font-medium underline">
                See all fridges
              </Link>
            </p>
          ) : (
            <p className="text-sm text-slate-600">
              {previews.length} files · {totalNew} new readings · {withProblems} with something to
              check. Nothing is saved until you press Save.
            </p>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            {previews.map((preview, index) => (
              <FilePreviewCard
                key={`${preview.fileName}-${index}`}
                preview={preview}
                loggerIds={loggerIds}
                onPickLogger={(loggerId) => void pickLogger(index, loggerId)}
                saved={result.saved}
              />
            ))}
          </div>

          {!result.saved && (
            <div className="fixed inset-x-0 bottom-14 border-t border-slate-200 bg-white/95 p-3 md:static md:border-0 md:bg-transparent md:p-0">
              <button
                onClick={() => void run(files, false)}
                disabled={isBusy || totalNew === 0}
                className="w-full rounded-lg bg-slate-900 px-4 py-3 font-semibold text-white disabled:opacity-40 md:w-auto"
              >
                Save {totalNew} new readings
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
