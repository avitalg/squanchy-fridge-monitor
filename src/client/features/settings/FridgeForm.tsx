import { type FormEvent, useState } from 'react';
import {
  fieldClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '../../components/controls.ts';
import type { FridgeFormValues } from '../../lib/api.ts';

interface Props {
  initial?: FridgeFormValues;
  branches: string[];
  submitLabel: string;
  onSubmit: (values: FridgeFormValues) => Promise<void>;
  onCancel?: () => void;
  /** Only when editing: deleting lives here, not on every row. */
  onDelete?: () => Promise<void>;
}

export function FridgeForm({
  initial,
  branches,
  submitLabel,
  onSubmit,
  onCancel,
  onDelete,
}: Props) {
  const [values, setValues] = useState<FridgeFormValues>(
    initial ?? { branch: '', name: '', limitC: 5 },
  );
  // Kept as text so the field can be emptied to type a new number; Number('') would be 0.
  const [limitText, setLimitText] = useState(String(values.limitC));
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    try {
      await onSubmit({ ...values, limitC: Number(limitText) });
      if (initial === undefined) {
        setValues({ ...values, name: '' });
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[1fr_1fr_6rem_auto] sm:items-end">
      <label className={labelClass}>
        Branch
        <input
          list="branches"
          value={values.branch}
          onChange={(event) => setValues({ ...values, branch: event.target.value })}
          className={`${fieldClass} w-full`}
          required
        />
        <datalist id="branches">
          {branches.map((branch) => (
            <option key={branch} value={branch} />
          ))}
        </datalist>
      </label>
      <label className={labelClass}>
        Fridge
        <input
          value={values.name}
          onChange={(event) => setValues({ ...values, name: event.target.value })}
          className={`${fieldClass} w-full`}
          required
        />
      </label>
      <label className={labelClass}>
        Limit °C
        <input
          type="number"
          step="0.5"
          value={limitText}
          onChange={(event) => setLimitText(event.target.value)}
          className={`${fieldClass} w-full`}
          required
        />
      </label>
      <div className="flex gap-2">
        <button className={primaryButtonClass}>{submitLabel}</button>
        {onCancel && (
          <button type="button" onClick={onCancel} className={secondaryButtonClass}>
            Cancel
          </button>
        )}
      </div>
      {onDelete && (
        <button
          type="button"
          onClick={() => onDelete().catch((caught: Error) => setError(caught.message))}
          className="justify-self-start rounded-lg px-2 py-1 text-sm font-medium text-red-700 hover:bg-red-50 sm:col-span-4"
        >
          Delete this fridge
        </button>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700 sm:col-span-4">
          {error}
        </p>
      )}
    </form>
  );
}
