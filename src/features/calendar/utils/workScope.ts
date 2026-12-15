/*
 * The gardens the work calendar covers: the current one, the ones chosen, or all of them.
 */

/** The ids of the gardens a scope covers. */
export function scopeGardenIds(
  scope: string,
  {
    all,
    selected,
    current,
  }: { readonly all: readonly string[]; readonly selected: readonly string[]; readonly current: string },
): readonly string[] {
  if (scope === 'all') return all;
  return scope === 'selected' ? selected : [current];
}
