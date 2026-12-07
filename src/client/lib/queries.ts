import { queryOptions } from '@tanstack/react-query';
import type { Period } from '../../shared/types.ts';
import { api } from './api.ts';

/** Every GET the client makes, with its cache key. Screens use these, not keys of their own. */
export const queries = {
  overview: (period?: Period) =>
    queryOptions({
      queryKey: ['overview', period ?? null],
      queryFn: () => api.overview(period),
    }),
  fridge: (id: number, period?: Period) =>
    queryOptions({
      queryKey: ['fridge', id, period ?? null],
      queryFn: () => api.fridge(id, period),
    }),
  report: (period?: Period, branch = '') =>
    queryOptions({
      queryKey: ['report', period ?? null, branch],
      queryFn: () => api.report(period, branch || undefined),
    }),
  settings: () => queryOptions({ queryKey: ['settings'], queryFn: () => api.settings() }),
};
