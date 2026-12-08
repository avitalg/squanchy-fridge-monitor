import { api } from './api.ts';

const reply = (status: number, body: unknown, type = 'application/json') =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': type },
  });

describe('api', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('throws the detail of a problem-details error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        reply(
          422,
          {
            type: 'about:blank',
            title: 'Unprocessable Entity',
            status: 422,
            detail: 'Fridge 9 does not exist',
          },
          'application/problem+json',
        ),
      ),
    );
    await expect(api.assignLogger('TL-0512', 9, '2026-09-01T00:00')).rejects.toThrow(
      'Fridge 9 does not exist',
    );
  });

  it('says the server could not be reached, not the browser\'s "Failed to fetch"', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    await expect(api.upload([], false)).rejects.toThrow(
      'Could not reach the server. Check the connection and try again.',
    );
  });

  it('loads a fridge page from its readings', async () => {
    const fetch = vi.fn(async () => reply(200, {}));
    vi.stubGlobal('fetch', fetch);
    await api.fridge(3, { from: '2026-09-14', to: '2026-09-20' });
    expect(fetch).toHaveBeenCalledWith(
      '/api/fridges/3/readings?from=2026-09-14&to=2026-09-20',
      expect.anything(),
    );
  });

  it('builds the settings from the fridge and logger lists', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        reply(200, url === '/api/fridges' ? [{ id: 1 }] : [{ id: 'TL-0512' }]),
      ),
    );
    expect(await api.settings()).toEqual({ fridges: [{ id: 1 }], loggers: [{ id: 'TL-0512' }] });
  });
});
