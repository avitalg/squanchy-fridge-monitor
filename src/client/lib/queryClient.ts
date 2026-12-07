import { MutationCache, QueryClient } from '@tanstack/react-query';

/**
 * The client's cache of server data (see "Client data" in docs/PLAN.md).
 * Any successful save can change any fridge's colour, so it marks the whole cache stale:
 * open screens load again, the others when they next open. Calls that save nothing
 * (the upload preview) opt out with `meta: { invalidates: false }`.
 */
export function createQueryClient(): QueryClient {
  const client: QueryClient = new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry: 1 },
    },
    mutationCache: new MutationCache({
      onSuccess: (_data, _variables, _onMutateResult, mutation) =>
        mutation.meta?.invalidates === false ? undefined : client.invalidateQueries(),
    }),
  });
  return client;
}
