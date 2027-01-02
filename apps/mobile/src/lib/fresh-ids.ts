/**
 * New ids for the entries of a list that repeat an earlier entry's id, as
 * index and id. The first entry keeps the id, so whatever refers to it still
 * finds it. The same list always gets the same ids, and none of them is an id
 * already in the list.
 */
export function freshIds(
  ids: readonly (string | undefined)[]
): [index: number, id: string][] {
  const taken = new Set(ids);
  if (taken.size === ids.length) return [];
  const seen = new Set<string>();
  const fresh: [index: number, id: string][] = [];
  ids.forEach((id, index) => {
    if (id === undefined) return;
    if (!seen.has(id)) {
      seen.add(id);
      return;
    }
    let n = 2;
    while (taken.has(`${id}-${n}`)) n++;
    const next = `${id}-${n}`;
    taken.add(next);
    fresh.push([index, next]);
  });
  return fresh;
}
