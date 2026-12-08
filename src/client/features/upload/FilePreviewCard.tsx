import { useState } from 'react';
import { findLoggerId } from '../../../server/domain/parseLoggerFile.ts';
import type { FilePreview, FridgeInfo, Unit } from '../../../shared/types.ts';
import { formatDateTime, plural } from '../../../shared/format.ts';
import {
  fieldClass,
  panelClass,
  secondaryButtonClass,
  selectClass,
  tapTargetClass,
} from '../../components/controls.ts';
import { PutInFridge } from './PutInFridge.tsx';

/** The select's own value for "type one that is not in the list". */
const NEW_LOGGER = 'new-logger';

interface Props {
  preview: FilePreview;
  /** Known loggers, offered when the file does not say which one it is. */
  loggers: { id: string; label: string }[];
  onPickLogger: (loggerId: string) => void;
  /** The logger Summer picked for this file, so she can change it. */
  pickedLoggerId?: string;
  /** Saves the logger's unit, when its values look like the other one. */
  onUseUnit?: (loggerId: string, unit: Unit) => void;
  /** Lets Summer put a logger that is in no fridge into one, without leaving this screen. */
  assign?: { fridges: FridgeInfo[]; isNewLogger: boolean; onDone: () => void };
  saved?: boolean;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[4.75rem_minmax(0,1fr)] items-center gap-x-3 py-1.5">
      <dt className="text-slate-600">{label}</dt>
      <dd className="min-w-0 font-medium wrap-break-word">{children}</dd>
    </div>
  );
}

export function FilePreviewCard({
  preview,
  loggers,
  onPickLogger,
  pickedLoggerId,
  onUseUnit,
  assign,
  saved = false,
}: Props) {
  const { loggerId, suggestedUnit } = preview;
  const [isTyping, setIsTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const [typedProblem, setTypedProblem] = useState<string | null>(null);
  // A logger typed here is not in the list yet, but the select must still show it.
  const options =
    pickedLoggerId && !loggers.some((logger) => logger.id === pickedLoggerId)
      ? [...loggers, { id: pickedLoggerId, label: `${pickedLoggerId} · new logger` }]
      : loggers;
  const pickTyped = () => {
    const id = findLoggerId(typed);
    if (id === null) {
      setTypedProblem('Logger IDs look like TL-0512');
      return;
    }
    setTypedProblem(null);
    setIsTyping(false);
    setTyped('');
    onPickLogger(id);
  };
  let readings: React.ReactNode = `${plural(preview.readingCount, 'reading')} · ${preview.newReadingCount} new`;
  if (saved) {
    readings = `${preview.savedCount} saved`;
  } else if (
    preview.readingCount > 0 &&
    preview.newReadingCount === 0 &&
    preview.differentCount === 0
  ) {
    readings = (
      <>
        {plural(preview.readingCount, 'reading')} ·{' '}
        <span className="text-emerald-700">Already saved</span>
      </>
    );
  }
  const selectId = `logger-${preview.fileName}`;
  return (
    <article className={`${panelClass} text-sm`}>
      <h2 className="truncate font-semibold" title={preview.fileName}>
        {preview.fileName}
      </h2>
      <dl className="mt-2 divide-y divide-slate-100">
        <Row label="Logger">
          {(saved || pickedLoggerId === undefined) && preview.loggerId !== null ? (
            preview.loggerId
          ) : preview.readingCount === 0 && pickedLoggerId === undefined ? (
            '—'
          ) : (
            <>
              <label htmlFor={selectId} className="sr-only">
                Logger
              </label>
              <select
                id={selectId}
                value={isTyping ? NEW_LOGGER : (pickedLoggerId ?? '')}
                onChange={(event) => {
                  if (event.target.value === NEW_LOGGER) {
                    setIsTyping(true);
                  } else {
                    setIsTyping(false);
                    onPickLogger(event.target.value);
                  }
                }}
                className={`${selectClass} w-full ${pickedLoggerId ? '' : 'border-amber-400 bg-amber-50'}`}
              >
                <option value="" disabled>
                  Choose…
                </option>
                {options.map((logger) => (
                  <option key={logger.id} value={logger.id}>
                    {logger.label}
                  </option>
                ))}
                <option value={NEW_LOGGER}>New logger…</option>
              </select>
              {isTyping && (
                <span className="mt-2 flex gap-2">
                  <label htmlFor={`${selectId}-new`} className="sr-only">
                    New logger ID
                  </label>
                  <input
                    id={`${selectId}-new`}
                    value={typed}
                    placeholder="TL-0512"
                    onChange={(event) => setTyped(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        pickTyped();
                      }
                    }}
                    className={`${fieldClass} min-w-0 flex-1`}
                  />
                  <button type="button" onClick={pickTyped} className={secondaryButtonClass}>
                    Use this logger
                  </button>
                </span>
              )}
              {typedProblem && (
                <span role="alert" className="mt-1 block text-sm text-red-700">
                  {typedProblem}
                </span>
              )}
            </>
          )}
        </Row>
        <Row label="Fridge">
          {preview.fridges.length === 0 ? (
            '—'
          ) : (
            <span className="block">
              {preview.fridges.map((fridge) => (
                <span key={fridge.id} className="block">
                  {fridge.branch} · {fridge.name}
                </span>
              ))}
            </span>
          )}
        </Row>
        <Row label="Unit">
          <span>°{preview.unit}</span>
          {preview.unit === 'F' && (
            <span className="ml-1 text-xs font-normal text-slate-600">(converted to °C)</span>
          )}
        </Row>
        <Row label="Readings">{readings}</Row>
        {preview.first && preview.last && (
          <Row label="Dates">
            {preview.first === preview.last
              ? formatDateTime(preview.first)
              : `${formatDateTime(preview.first)} – ${formatDateTime(preview.last)}`}
          </Row>
        )}
      </dl>
      {assign &&
        !saved &&
        loggerId !== null &&
        preview.readingCount > 0 &&
        preview.fridges.length === 0 &&
        preview.first !== null && (
          <PutInFridge
            loggerId={loggerId}
            unit={preview.unit}
            isNewLogger={assign.isNewLogger}
            start={preview.first}
            fridges={assign.fridges}
            onDone={assign.onDone}
          />
        )}
      {preview.problems.length > 0 ? (
        <ul className="mt-2 space-y-1 rounded-md bg-amber-50 p-2 text-amber-900">
          {preview.problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
          {onUseUnit && loggerId !== null && suggestedUnit !== null && !saved && (
            <li>
              <button
                type="button"
                onClick={() => onUseUnit(loggerId, suggestedUnit)}
                className={`${tapTargetClass} mt-1 rounded-lg bg-amber-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-800`}
              >
                Use °{suggestedUnit} for {loggerId}
              </button>
            </li>
          )}
        </ul>
      ) : (
        <p className="mt-2 rounded-md bg-emerald-50 p-2 text-emerald-800">No problems found</p>
      )}
    </article>
  );
}
