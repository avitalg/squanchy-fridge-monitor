import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { FridgeInfo, Unit } from '../../../shared/types.ts';
import { panelClass, selectClass } from '../../components/controls.ts';
import { ErrorMessage, Loading } from '../../components/PageState.tsx';
import { api, type FridgeFormValues } from '../../lib/api.ts';
import { queries } from '../../lib/queries.ts';
import { AssignLoggerForm } from './AssignLoggerForm.tsx';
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
    return (
      <li className="py-2">
        <FridgeForm
          initial={{ branch: fridge.branch, name: fridge.name, limitC: fridge.limitC }}
          branches={branches}
          submitLabel="Save"
          onSubmit={async (values) => {
            await update.mutateAsync(values);
            setIsEditing(false);
          }}
          onCancel={() => setIsEditing(false)}
        />
      </li>
    );
  }

  const confirmRemove = () => {
    if (
      window.confirm(`Delete ${fridge.branch} · ${fridge.name}? Its readings stay with its logger.`)
    ) {
      remove.mutate();
    }
  };

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
      <span>
        <span className="font-medium">{fridge.name}</span>
        <span className="text-slate-500">
          {' '}
          · limit {fridge.limitC}°C · {fridge.loggerId ?? 'no logger'}
        </span>
      </span>
      <span className="flex shrink-0 gap-1">
        <button
          onClick={() => setIsEditing(true)}
          className="rounded-lg px-2 py-1 font-medium text-slate-700 hover:bg-slate-100"
        >
          Edit
        </button>
        <button
          onClick={confirmRemove}
          disabled={remove.isPending}
          className="rounded-lg px-2 py-1 font-medium text-red-700 hover:bg-red-50"
        >
          Delete
        </button>
      </span>
      {remove.error && (
        <p role="alert" className="w-full text-red-700">
          {remove.error.message}
        </p>
      )}
    </li>
  );
}

export function SettingsPage() {
  const { data, error } = useQuery(queries.settings());
  const createFridge = useMutation({ mutationFn: api.createFridge });
  const saveUnit = useMutation({
    mutationFn: ({ id, unit }: { id: string; unit: Unit }) => api.saveLogger(id, unit),
  });
  if (error) {
    return <ErrorMessage message={error.message} />;
  }
  if (!data) {
    return <Loading />;
  }

  const branches = [...new Set(data.fridges.map((fridge) => fridge.branch))];
  const fridgeName = (id: number | null) => {
    const fridge = data.fridges.find((candidate) => candidate.id === id);
    return fridge ? `${fridge.branch} · ${fridge.name}` : 'Not in a fridge';
  };
  // Show the unit just chosen while it saves, not the old one.
  const unitOf = (id: string, saved: Unit): Unit =>
    saveUnit.isPending && saveUnit.variables.id === id ? saveUnit.variables.unit : saved;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">Settings</h1>

      <Section title="Fridges">
        {branches.map((branch) => (
          <div key={branch}>
            <h3 className="text-xs font-semibold tracking-[0.14em] text-slate-500 uppercase">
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

      <Section title="Put a logger in a fridge">
        <AssignLoggerForm
          fridges={data.fridges}
          loggerIds={data.loggers.map((logger) => logger.id)}
        />
      </Section>

      <Section title="Loggers">
        <p className="text-xs text-slate-500">
          Set °F for loggers that show Fahrenheit (like the old one in Haifa). Their readings are
          stored in °C.
        </p>
        <ul className="divide-y divide-slate-100">
          {data.loggers.map((logger) => (
            <li key={logger.id} className="flex items-center justify-between gap-2 py-2 text-sm">
              <span>
                <span className="font-medium">{logger.id}</span>
                <span className="text-slate-500"> · {fridgeName(logger.fridgeId)}</span>
              </span>
              <select
                aria-label={`Unit for ${logger.id}`}
                value={unitOf(logger.id, logger.unit)}
                onChange={(event) =>
                  saveUnit.mutate({ id: logger.id, unit: event.target.value as Unit })
                }
                className={`${selectClass} w-24 font-medium`}
              >
                <option value="C">°C</option>
                <option value="F">°F</option>
              </select>
            </li>
          ))}
        </ul>
        {saveUnit.error && <ErrorMessage message={saveUnit.error.message} />}
      </Section>
    </div>
  );
}
