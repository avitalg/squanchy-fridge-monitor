import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { FridgeInfo } from '../../../shared/types.ts';
import { panelClass, tapTargetClass } from '../../components/controls.ts';
import { ErrorMessage, Loading } from '../../components/PageState.tsx';
import { api, type FridgeFormValues } from '../../lib/api.ts';
import { usePageTitle } from '../../lib/usePageTitle.ts';
import { queries } from '../../lib/queries.ts';
import { FridgeForm } from './FridgeForm.tsx';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={`${panelClass} space-y-3`}>
      <h2 className="font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

function FridgeRow({ fridge, branches }: { fridge: FridgeInfo; branches: string[] }) {
  const [isEditing, setIsEditing] = useState(false);
  const update = useMutation({
    mutationFn: (values: FridgeFormValues) => api.updateFridge(fridge.id, values),
  });
  const remove = useMutation({ mutationFn: () => api.deleteFridge(fridge.id) });

  if (isEditing) {
    const confirmRemove = async () => {
      if (
        window.confirm(
          `Delete ${fridge.branch} · ${fridge.name}? Its readings stay with its logger.`,
        )
      ) {
        await remove.mutateAsync();
      }
    };
    return (
      <li className="py-3">
        <FridgeForm
          initial={{ branch: fridge.branch, name: fridge.name, limitC: fridge.limitC }}
          branches={branches}
          submitLabel="Save"
          onSubmit={async (values) => {
            await update.mutateAsync(values);
            setIsEditing(false);
          }}
          onCancel={() => setIsEditing(false)}
          onDelete={confirmRemove}
        />
      </li>
    );
  }

  return (
    <li className="flex items-center justify-between gap-3 py-2.5 text-sm">
      <span className="min-w-0">
        <span className="font-medium">{fridge.name}</span>
        <span className="block text-xs text-slate-600">
          Limit {fridge.limitC}°C · {fridge.loggerId ?? 'no logger'}
        </span>
      </span>
      <button
        onClick={() => setIsEditing(true)}
        aria-label={`Edit ${fridge.branch} ${fridge.name}`}
        className={`${tapTargetClass} shrink-0 rounded-lg px-2.5 py-1 font-medium text-sky-700 hover:bg-sky-50`}
      >
        Edit
      </button>
    </li>
  );
}

export function SettingsPage() {
  usePageTitle('Settings');
  const { data, error } = useQuery(queries.settings());
  const createFridge = useMutation({ mutationFn: api.createFridge });
  if (error) {
    return <ErrorMessage message={error.message} />;
  }
  if (!data) {
    return <Loading />;
  }

  const branches = [...new Set(data.fridges.map((fridge) => fridge.branch))];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-slate-600">
          To move a logger, use the Logger section of its new fridge. A logger that reads °F is
          fixed when you upload its file.
        </p>
      </div>

      <Section title="Fridges">
        {branches.map((branch) => (
          <div key={branch}>
            <h3 className="text-xs font-semibold tracking-[0.14em] text-slate-600 uppercase">
              {branch}
            </h3>
            <ul className="divide-y divide-slate-100">
              {data.fridges
                .filter((fridge) => fridge.branch === branch)
                .map((fridge) => (
                  <FridgeRow key={fridge.id} fridge={fridge} branches={branches} />
                ))}
            </ul>
          </div>
        ))}
        <div className="border-t border-slate-200 pt-3">
          <h3 className="mb-1 text-sm font-medium">Add a fridge</h3>
          <FridgeForm
            branches={branches}
            submitLabel="Add"
            onSubmit={async (values) => {
              await createFridge.mutateAsync(values);
            }}
          />
        </div>
      </Section>
    </div>
  );
}
