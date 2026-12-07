import { createTestQueryClient } from '../test/render.tsx';
import { queries } from './queries.ts';

vi.mock('./api.ts', () => ({
  api: { overview: vi.fn(async () => ({ period: null, branches: [] })) },
}));

async function save(
  client: ReturnType<typeof createTestQueryClient>,
  options: { fails?: boolean; meta?: Record<string, unknown> } = {},
) {
  const mutation = client.getMutationCache().build(client, {
    mutationFn: async () => {
      if (options.fails) {
        throw new Error('Nope');
      }
      return 'ok';
    },
    meta: options.meta,
  });
  await mutation.execute(undefined).catch(() => undefined);
}

describe('createQueryClient', () => {
  it('marks every screen stale after a save, so it loads again', async () => {
    const client = createTestQueryClient();
    await client.fetchQuery(queries.overview());

    await save(client);

    expect(client.getQueryState(queries.overview().queryKey)?.isInvalidated).toBe(true);
  });

  it('keeps the cache after a failed save', async () => {
    const client = createTestQueryClient();
    await client.fetchQuery(queries.overview());

    await save(client, { fails: true });

    expect(client.getQueryState(queries.overview().queryKey)?.isInvalidated).toBe(false);
  });

  it('keeps the cache after a call that saves nothing (the upload preview)', async () => {
    const client = createTestQueryClient();
    await client.fetchQuery(queries.overview());

    await save(client, { meta: { invalidates: false } });

    expect(client.getQueryState(queries.overview().queryKey)?.isInvalidated).toBe(false);
  });
});

describe('queries', () => {
  it('gives each fridge and period its own key', () => {
    const period = { from: '2026-09-14', to: '2026-09-20' };
    expect(queries.fridge(1, period).queryKey).not.toEqual(queries.fridge(2, period).queryKey);
    expect(queries.fridge(1, period).queryKey).not.toEqual(queries.fridge(1).queryKey);
    expect(queries.report(period, 'Haifa').queryKey).not.toEqual(queries.report(period).queryKey);
  });
});
