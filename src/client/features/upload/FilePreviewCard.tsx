import type { FilePreview } from '../../../shared/types.ts';
import { formatDateTime } from '../../../shared/format.ts';
import { panelClass, selectClass } from '../../components/controls.ts';

interface Props {
  preview: FilePreview;
  /** Known loggers, offered when the file does not say which one it is. */
  loggerIds: string[];
  onPickLogger: (loggerId: string) => void;
  saved?: boolean;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 py-1">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

export function FilePreviewCard({ preview, loggerIds, onPickLogger, saved = false }: Props) {
  const selectId = `logger-${preview.fileName}`;
  return (
    <article className={`${panelClass} text-sm`}>
      <h3 className="truncate font-semibold" title={preview.fileName}>
        {preview.fileName}
      </h3>
      <dl className="mt-2 divide-y divide-slate-100">
        <Row label="Logger">
          {preview.loggerId ?? (
            <>
              <label htmlFor={selectId} className="sr-only">
                Logger
              </label>
              <select
                id={selectId}
                defaultValue=""
                onChange={(event) => onPickLogger(event.target.value)}
                className={`${selectClass} border-amber-400 bg-amber-50`}
              >
                <option value="" disabled>
                  Choose…
                </option>
                {loggerIds.map((id) => (
                  <option key={id} value={id}>
                    {id}
                  </option>
                ))}
              </select>
            </>
          )}
        </Row>
        <Row label="Fridge">
          {preview.fridges.length === 0
            ? '—'
            : preview.fridges.map((fridge) => `${fridge.branch} · ${fridge.name}`).join(', ')}
        </Row>
        <Row label="Unit">
          <span>°{preview.unit}</span>
          {preview.unit === 'F' && (
            <span className="ml-1 text-xs font-normal text-slate-500">(converted to °C)</span>
          )}
        </Row>
        <Row label="Readings">
          {saved
            ? `${preview.savedCount} saved`
            : `${preview.readingCount} readings · ${preview.newReadingCount} new`}
        </Row>
        {preview.first && preview.last && (
          <Row label="Dates">
            {formatDateTime(preview.first)} – {formatDateTime(preview.last)}
          </Row>
        )}
      </dl>
      {preview.problems.length > 0 ? (
        <ul className="mt-2 space-y-1 rounded-md bg-amber-50 p-2 text-amber-900">
          {preview.problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 rounded-md bg-emerald-50 p-2 text-emerald-800">No problems found</p>
      )}
    </article>
  );
}
