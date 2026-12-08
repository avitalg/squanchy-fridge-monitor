import type {
  Assignment,
  FridgeInfo,
  FridgePage,
  LoggerInfo,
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
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    });
  } catch {
    // On a phone between branches, this is the error Summer will meet most.
    throw new Error('Could not reach the server. Check the connection and try again.');
  }
  const text = await response.text();
  const body = text === '' ? undefined : JSON.parse(text);
  if (!response.ok) {
    // Errors are RFC 9457 problem details: `detail` says what went wrong.
    throw new Error(body?.detail ?? body?.title ?? `Request failed (${response.status})`);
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
  overview: (period?: Period) => request<Overview>(`/overview${periodQuery(period)}`),
  fridge: (id: number, period?: Period) =>
    request<FridgePage>(`/fridges/${id}/readings${periodQuery(period)}`),
  report: (period?: Period, branch?: string) =>
    request<Report>(`/report${periodQuery(period, { branch })}`),
  settings: async (): Promise<SettingsData> => {
    const [fridges, loggers] = await Promise.all([
      request<FridgeInfo[]>('/fridges'),
      request<LoggerInfo[]>('/loggers'),
    ]);
    return { fridges, loggers };
  },
  upload: (files: UploadFileInput[], dryRun: boolean) =>
    send<UploadResult>('POST', `/uploads${dryRun ? '?dryRun=true' : ''}`, { files }),
  createFridge: (values: FridgeFormValues) => send<FridgeInfo>('POST', '/fridges', values),
  updateFridge: (id: number, values: FridgeFormValues) =>
    send<void>('PUT', `/fridges/${id}`, values),
  deleteFridge: (id: number) => request<void>(`/fridges/${id}`, { method: 'DELETE' }),
  saveLogger: (id: string, unit: Unit) =>
    send<LoggerInfo | undefined>('PUT', `/loggers/${id}`, { unit }),
  assignLogger: (loggerId: string, fridgeId: number, start: string) =>
    send<Assignment>('POST', '/assignments', { loggerId, fridgeId, start }),
};
