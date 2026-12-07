import { type FormEvent, useState } from 'react';
import type { FridgeInfo } from '../../../shared/types.ts';
import { api } from '../../lib/api.ts';

const inputClass =
  'mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900';

/** Now, as `YYYY-MM-DDTHH:mm` local time, for a datetime-local input. */
const nowLocal = (): string => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

interface Props {
  fridges: FridgeInfo[];
  loggerIds: string[];
  onDone: () => void;
}

export function AssignLoggerForm({ fridges, loggerIds, onDone }: Props) {
  const [loggerId, setLoggerId] = useState('');
  const [fridgeId, setFridgeId] = useState('');
  const [start, setStart] = useState(nowLocal);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await api.assignLogger(loggerId, Number(fridgeId), start);
      setMessage({ text: `${loggerId.toUpperCase()} is now in that fridge.`, isError: false });
      onDone();
    } catch (caught) {
      setMessage({
        text: caught instanceof Error ? caught.message : String(caught),
        isError: true,
      });
    }
  };

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="text-xs font-medium text-slate-600">
          Logger
          <input
            list="logger-ids"
            value={loggerId}
            placeholder="TL-0512"
            onChange={(event) => setLoggerId(event.target.value)}
            className={inputClass}
            required
          />
          <datalist id="logger-ids">
            {loggerIds.map((id) => (
              <option key={id} value={id} />
            ))}
          </datalist>
        </label>
        <label className="text-xs font-medium text-slate-600">
          Fridge
          <select
            value={fridgeId}
            onChange={(event) => setFridgeId(event.target.value)}
            className={inputClass}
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
        <label className="text-xs font-medium text-slate-600">
          From
          <input
            type="datetime-local"
            value={start}
            onChange={(event) => setStart(event.target.value)}
            className={inputClass}
            required
          />
        </label>
      </div>
      <p className="text-xs text-slate-500">
        Readings before this time stay with the fridge the logger was in before. A new logger ID is
        added automatically.
      </p>
      <button className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white">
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
