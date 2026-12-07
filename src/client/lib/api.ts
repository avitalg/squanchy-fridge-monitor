import type {
  FridgePage,
  Overview,
  Period,
  Report,
  SettingsData,
  Unit,
  UploadFileInput,
  UploadResult,
} from '../../shared/types.ts';

export interface FridgeFormValues {
  branch: string;
  name: string;
  limitC: number;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  const text = await response.text();
  const body = text === '' ? undefined : JSON.parse(text);
  if (!response.ok) {
    throw new Error(body?.error ?? `Request failed (${response.status})`);
  }
  return body as T;
}

const send = <T>(method: string, path: string, body: unknown): Promise<T> =>
  request<T>(path, { method, body: JSON.stringify(body) });

const periodQuery = (period?: Period, extra: Record<string, string | undefined> = {}): string => {
  const params = new URLSearchParams();
  Object.entries({ ...period, ...extra }).forEach(([key, value]) => {
    if (value) {
      params.set(key, value);
    }
  });
  const query = params.toString();
  return query === '' ? '' : `?${query}`;
};

export const api = {
  overview: () => request<Overview>('/overview'),
  fridge: (id: number, period?: Period) =>
    request<FridgePage>(`/fridges/${id}${periodQuery(period)}`),
  report: (period?: Period, branch?: string) =>
    request<Report>(`/report${periodQuery(period, { branch })}`),
  settings: () => request<SettingsData>('/settings'),
  upload: (files: UploadFileInput[], dryRun: boolean) =>
    send<UploadResult>('POST', `/uploads${dryRun ? '?dryRun=true' : ''}`, { files }),
  createFridge: (values: FridgeFormValues) => send<{ id: number }>('POST', '/fridges', values),
  updateFridge: (id: number, values: FridgeFormValues) =>
    send<void>('PUT', `/fridges/${id}`, values),
  deleteFridge: (id: number) => request<void>(`/fridges/${id}`, { method: 'DELETE' }),
  saveLogger: (id: string, unit: Unit) => send<void>('PUT', `/loggers/${id}`, { unit }),
  assignLogger: (loggerId: string, fridgeId: number, start: string) =>
    send<void>('POST', '/assignments', { loggerId, fridgeId, start }),
};
