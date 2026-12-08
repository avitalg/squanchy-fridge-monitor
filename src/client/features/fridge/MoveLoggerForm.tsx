import { useMutation, useQuery } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { findLoggerId } from '../../../server/domain/parseLoggerFile.ts';
import {
  fieldClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '../../components/controls.ts';
import { api } from '../../lib/api.ts';
import { queries } from '../../lib/queries.ts';

/** Now, as `YYYY-MM-DDTHH:mm` local time, for a datetime-local input. */
const nowLocal = (): string => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

/** Puts a logger in this fridge from a time; its previous fridge keeps the readings before it. */
export function MoveLoggerForm({ fridgeId, onDone }: { fridgeId: number; onDone: () => void }) {
  const [loggerId, setLoggerId] = useState('');
  const [start, setStart] = useState(nowLocal);
  const settings = useQuery(queries.settings());
  const move = useMutation({
    mutationFn: () => api.assignLogger(loggerId, fridgeId, start),
    onSuccess: onDone,
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // A move can't be undone, and a typo would make a new logger and take the real one out.
    const id = findLoggerId(loggerId);
    const isNew = id !== null && !settings.data?.loggers.some((logger) => logger.id === id);
    if (isNew && !window.confirm(`${id} is new. Create it?`)) {
      return;
    }
    move.mutate();
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={labelClass}>
          Logger
          <input
            value={loggerId}
            placeholder="TL-0512"
            onChange={(event) => setLoggerId(event.target.value)}
            className={`${fieldClass} w-full`}
            required
          />
        </label>
        <label className={labelClass}>
          From
          <input
            type="datetime-local"
            value={start}
            onChange={(event) => setStart(event.target.value)}
            className={`${fieldClass} w-full`}
            required
          />
        </label>
      </div>
      <p className="text-xs text-slate-600">
        Readings before this time stay with the fridge the logger was in before.
      </p>
      <div className="flex gap-2">
        {/* Until the loggers are known, a typo could not be caught. */}
        <button disabled={move.isPending || !settings.data} className={primaryButtonClass}>
          Put in this fridge
        </button>
        <button type="button" onClick={onDone} className={secondaryButtonClass}>
          Cancel
        </button>
      </div>
      {move.error && (
        <p role="alert" className="text-sm text-red-700">
          {move.error.message}
        </p>
      )}
    </form>
  );
}
