import { type FormEvent, useState } from 'react';
import type { FridgeFormValues } from '../../lib/api.ts';

interface Props {
  initial?: FridgeFormValues;
  branches: string[];
  submitLabel: string;
  onSubmit: (values: FridgeFormValues) => Promise<void>;
  onCancel?: () => void;
}

const inputClass =
  'mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900';

export function FridgeForm({ initial, branches, submitLabel, onSubmit, onCancel }: Props) {
  const [values, setValues] = useState<FridgeFormValues>(
    initial ?? { branch: '', name: '', limitC: 5 },
  );
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    try {
      await onSubmit(values);
      if (initial === undefined) {
        setValues({ branch: values.branch, name: '', limitC: values.limitC });
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-2 sm:grid-cols-[1fr_1fr_6rem_auto] sm:items-end">
      <label className="text-xs font-medium text-slate-600">
        Branch
        <input
          list="branches"
          value={values.branch}
          onChange={(event) => setValues({ ...values, branch: event.target.value })}
          className={inputClass}
          required
        />
        <datalist id="branches">
          {branches.map((branch) => (
            <option key={branch} value={branch} />
          ))}
        </datalist>
      </label>
      <label className="text-xs font-medium text-slate-600">
        Fridge
        <input
          value={values.name}
          onChange={(event) => setValues({ ...values, name: event.target.value })}
          className={inputClass}
          required
        />
      </label>
      <label className="text-xs font-medium text-slate-600">
        Limit °C
        <input
          type="number"
          step="0.5"
          value={values.limitC}
          onChange={(event) => setValues({ ...values, limitC: Number(event.target.value) })}
          className={inputClass}
          required
        />
      </label>
      <div className="flex gap-2">
        <button className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white">
          {submitLabel}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          >
            Cancel
          </button>
        )}
      </div>
      {error && <p className="text-sm text-red-700 sm:col-span-4">{error}</p>}
    </form>
  );
}
