import { toHref } from '@/lib/href';

// The pages a roll's page opens. Only ids go in a route, never coordinates.
export const addFramePath = (rollId: string) =>
  toHref(`/shoot/film-log/shot?rollId=${encodeURIComponent(rollId)}`);
export const rollMapPath = (rollId: string) =>
  toHref(`/shoot/film-log/roll-map?rollId=${encodeURIComponent(rollId)}`);
export const editRollPath = (rollId: string) =>
  toHref(`/shoot/film-log/roll-form?rollId=${encodeURIComponent(rollId)}`);
