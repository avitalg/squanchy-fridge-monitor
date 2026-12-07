import { useState } from 'react';
import type { FridgeInfo, Unit } from '../../../shared/types.ts';
import { ErrorMessage, Loading } from '../../components/PageState.tsx';
import { api } from '../../lib/api.ts';
import { useApi } from '../../lib/useApi.ts';
import { AssignLoggerForm } from './AssignLoggerForm.tsx';
import { FridgeForm } from './FridgeForm.tsx';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-3 md:p-4">
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function FridgeRow({
  fridge,
  branches,
  onChange,
}: {
  fridge: FridgeInfo;
  branches: string[];
  onChange: () => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  if (isEditing) {
    return (
      <li className="py-2">
        <FridgeForm
          initial={{ branch: fridge.branch, name: fridge.name, limitC: fridge.limitC }}
          branches={branches}
          submitLabel="Save"
          onSubmit={async (values) => {
            await api.updateFridge(fridge.id, values);
            setIsEditing(false);
            onChange();
          }}
          onCancel={() => setIsEditing(false)}
        />
      </li>
    );
  }

  const remove = async () => {
    if (
      window.confirm(`Delete ${fridge.branch} · ${fridge.name}? Its readings stay with its logger.`)
    ) {
      await api.deleteFridge(fridge.id);
      onChange();
    }
  };

  return (
    <li className="flex items-center justify-between gap-2 py-2 text-sm">
      <span>
        <span className="font-medium">{fridge.name}</span>
        <span className="text-slate-500">
          {' '}
          · limit {fridge.limitC}°C · {fridge.loggerId ?? 'no logger'}
        </span>
      </span>
      <span className="flex shrink-0 gap-3">
        <button onClick={() => setIsEditing(true)} className="text-blue-700">
          Edit
        </button>
        <button onClick={() => void remove()} className="text-red-700">
          Delete
        </button>
      </span>
    </li>
  );
}

export function SettingsPage() {
  const { data, error, reload } = useApi('settings', api.settings);
  if (error) {
    return <ErrorMessage message={error} />;
  }
  if (!data) {
    return <Loading />;
  }

  const branches = [...new Set(data.fridges.map((fridge) => fridge.branch))];
  const fridgeName = (id: number | null) => {
    const fridge = data.fridges.find((candidate) => candidate.id === id);
    return fridge ? `${fridge.branch} · ${fridge.name}` : 'Not in a fridge';
  };
  const setUnit = async (id: string, unit: Unit) => {
    await api.saveLogger(id, unit);
    reload();
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Settings</h1>

      <Section title="Fridges">
        {branches.map((branch) => (
          <div key={branch}>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {branch}
            </h3>
            <ul className="divide-y divide-slate-100">
              {data.fridges
                .filter((fridge) => fridge.branch === branch)
                .map((fridge) => (
                  <FridgeRow
                    key={fridge.id}
                    fridge={fridge}
                    branches={branches}
                    onChange={reload}
                  />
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
              await api.createFridge(values);
              reload();
            }}
          />
        </div>
      </Section>

      <Section title="Put a logger in a fridge">
        <AssignLoggerForm
          fridges={data.fridges}
          loggerIds={data.loggers.map((logger) => logger.id)}
          onDone={reload}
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
                value={logger.unit}
                onChange={(event) => void setUnit(logger.id, event.target.value as Unit)}
                className="rounded-md border border-slate-300 bg-white px-2 py-1"
              >
                <option value="C">°C</option>
                <option value="F">°F</option>
              </select>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
