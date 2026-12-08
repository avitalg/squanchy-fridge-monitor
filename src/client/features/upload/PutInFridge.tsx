import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useId, useState } from 'react';
import { DEFAULT_LIMIT_C } from '../../../server/domain/config.ts';
import { formatDateTime } from '../../../shared/format.ts';
import type { FridgeInfo, Unit } from '../../../shared/types.ts';
import { fieldClass, labelClass, primaryButtonClass } from '../../components/controls.ts';
import { ErrorMessage } from '../../components/PageState.tsx';
import { api } from '../../lib/api.ts';

interface Props {
  loggerId: string;
  /** The unit shown in the preview. A logger new to the app is saved with it. */
  unit: Unit;
  isNewLogger: boolean;
  /** The file's first reading: the logger is in the fridge from then. */
  start: string;
  fridges: FridgeInfo[];
  onDone: () => void;
}

/** `tel  aviv` and `Tel Aviv` are the same branch: nobody types them the same way twice. */
const sameText = (a: string, b: string): boolean =>
  a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * For a logger that is in no fridge: pick a branch and fridge we have, or type new ones.
 * Needs no new endpoints: it makes the fridge when there is none, then moves the logger in.
 */
export function PutInFridge({ loggerId, unit, isNewLogger, start, fridges, onDone }: Props) {
  const listId = useId();
  const [branch, setBranch] = useState('');
  const [name, setName] = useState('');
  const queryClient = useQueryClient();

  const branches: string[] = [];
  for (const fridge of fridges) {
    if (!branches.some((known) => sameText(known, fridge.branch))) {
      branches.push(fridge.branch);
    }
  }
  const branchFridges = fridges.filter((fridge) => sameText(fridge.branch, branch));
  const existing = branchFridges.find((fridge) => sameText(fridge.name, name));

  const put = useMutation({
    mutationFn: async () => {
      // A unit that was only guessed would be lost: the logger is made here, before the upload.
      if (isNewLogger) {
        await api.saveLogger(loggerId, unit);
      }
      const fridgeId =
        existing?.id ??
        (
          await api.createFridge({
            branch: branch.trim(),
            name: name.trim(),
            limitC: DEFAULT_LIMIT_C,
          })
        ).id;
      await api.assignLogger(loggerId, fridgeId, start);
    },
    onSuccess: onDone,
    // The fridge may have been made before the move failed: load the list again, so a second try
    // finds it instead of making it twice.
    onError: () => queryClient.invalidateQueries(),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    put.mutate();
  };

  return (
    <form onSubmit={submit} className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3">
      <p className="font-medium">
        Put {loggerId} in a fridge, from {formatDateTime(start)}
      </p>
      <label className={labelClass}>
        Branch
        <input
          list={`${listId}-branches`}
          value={branch}
          onChange={(event) => setBranch(event.target.value)}
          className={`${fieldClass} w-full`}
          required
        />
        <datalist id={`${listId}-branches`}>
          {branches.map((known) => (
            <option key={known} value={known} />
          ))}
        </datalist>
      </label>
      <label className={labelClass}>
        Fridge
        <input
          list={`${listId}-fridges`}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={`${fieldClass} w-full`}
          required
        />
        <datalist id={`${listId}-fridges`}>
          {branchFridges.map((fridge) => (
            <option key={fridge.id} value={fridge.name} />
          ))}
        </datalist>
      </label>
      {branch.trim() !== '' && name.trim() !== '' && existing === undefined && (
        <p className="text-slate-600">
          A new fridge will be made: {branch.trim()} · {name.trim()}
        </p>
      )}
      {put.error && <ErrorMessage message={put.error.message} />}
      <button type="submit" disabled={put.isPending} className={primaryButtonClass}>
        Put {loggerId} in this fridge
      </button>
    </form>
  );
}
