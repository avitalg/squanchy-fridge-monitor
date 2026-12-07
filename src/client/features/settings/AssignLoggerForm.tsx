import { useMutation } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import type { FridgeInfo } from '../../../shared/types.ts';
import {
  fieldClass,
  labelClass,
  primaryButtonClass,
  selectClass,
} from '../../components/controls.ts';
import { api } from '../../lib/api.ts';

/** Now, as `YYYY-MM-DDTHH:mm` local time, for a datetime-local input. */
const nowLocal = (): string => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

interface Props {
  fridges: FridgeInfo[];
  loggerIds: string[];
}

export function AssignLoggerForm({ fridges, loggerIds }: Props) {
  const [loggerId, setLoggerId] = useState('');
  const [fridgeId, setFridgeId] = useState('');
  const [start, setStart] = useState(nowLocal);
  const assign = useMutation({
    mutationFn: (id: string) => api.assignLogger(id, Number(fridgeId), start),
  });
  const message = assign.isSuccess
    ? { text: `${assign.variables.toUpperCase()} is now in that fridge.`, isError: false }
    : assign.error && { text: assign.error.message, isError: true };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    assign.mutate(loggerId);
  };

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className={labelClass}>
          Logger
          <input
            list="logger-ids"
            value={loggerId}
            placeholder="TL-0512"
            onChange={(event) => setLoggerId(event.target.value)}
            className={`${fieldClass} w-full`}
            required
          />
          <datalist id="logger-ids">
            {loggerIds.map((id) => (
              <option key={id} value={id} />
            ))}
          </datalist>
        </label>
        <label className={labelClass}>
          Fridge
          <select
            value={fridgeId}
            onChange={(event) => setFridgeId(event.target.value)}
            className={`${selectClass} w-full`}
            required
          >
            <option value="" disabled>
              Choose…
            </option>
            {fridges.map((fridge) => (
              <option key={fridge.id} value={fridge.id}>
                {fridge.branch} · {fridge.name}
              </option>
            ))}
          </select>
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
      <p className="text-xs text-slate-500">
        Readings before this time stay with the fridge the logger was in before. A new logger ID is
        added automatically.
      </p>
      <button disabled={assign.isPending} className={primaryButtonClass}>
        Put logger in fridge
      </button>
      {message && (
        <p className={`text-sm ${message.isError ? 'text-red-700' : 'text-emerald-700'}`}>
          {message.text}
        </p>
      )}
    </form>
  );
}
