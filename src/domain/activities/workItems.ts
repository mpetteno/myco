/*
 * The lines of an activity's work: those written from the plan, whose id names what they are about,
 * and those of a person. A draft writes its own lines again whenever it changes, but not one that a
 * person changed or took away: a changed line keeps its name under another id, and the names of
 * those taken away are kept with the row. See docs/activities.md, "Work instructions and completion".
 */

import type { WorkItem } from './activityWork';

/** A line written from the plan: what it is about, unique in its activity, and its words. */
export type WorkLine = { readonly key: string; readonly text: string };

/** The work of a draft row as it is kept: its lines, and the names of those taken away. */
export type KeptWork = { readonly workItems?: readonly WorkItem[]; readonly removedWork?: readonly string[] };

const WRITTEN = 'auto:';

const CHANGED = 'edited:';

// What a line's name keeps of the id of its bed or area.
const NAMED_ID_LENGTH = 80;

/** The steps the line of a transplant is named by: all the plants of its crop at once, or one turn of them. */
export const TRANSPLANT_STEP = 'transplant';
export const TURN_STEP = 'turn';

/** Lines written from the plan as items to tick. */
export const writtenItems = (lines: readonly WorkLine[]): WorkItem[] =>
  lines.map(({ key, text }) => ({ id: `${WRITTEN}${key}`, text, done: false }));

/** What an item is known by however its words change: the name of its line, or the id of one added by hand. */
export const workItemKey = (id: string): string =>
  [WRITTEN, CHANGED].reduce((key, prefix) => (key.startsWith(prefix) ? key.slice(prefix.length) : key), id);

/**
 * The work of a row with the lines the plan writes now: a new line stands after the one it follows
 * in the plan, one no longer written goes, and those of a person stay.
 */
export function currentWork({ workItems = [], removedWork = [] }: KeptWork, now: readonly WorkItem[]): WorkItem[] {
  // A list that is all a person's, with no line known as taken away, is left as it is: an activity moved
  // back to the draft no longer tells which of the plan's lines its person took away.
  if (workItems.length && !removedWork.length && !workItems.some(({ id }) => fromPlan(id))) return [...workItems];
  const written = new Map(now.map((item) => [item.id, item]));
  const kept = workItems.flatMap((item) => {
    const line = written.get(item.id);
    if (!line) return item.id.startsWith(WRITTEN) ? [] : [item];
    return [line.text === item.text ? item : line];
  });
  const known = new Set([...kept.map(({ id }) => workItemKey(id)), ...removedWork]);
  for (const [index, line] of now.entries()) {
    const key = workItemKey(line.id);
    if (known.has(key)) continue;
    const before = new Set(now.slice(0, index).map(({ id }) => workItemKey(id)));
    const last = kept.filter(({ id }) => before.has(workItemKey(id))).at(-1);
    kept.splice(last ? kept.indexOf(last) + 1 : 0, 0, line);
  }
  return kept;
}

/** The work of a row after a person changed its list, from the one shown before. */
export function changedWork({ workItems = [], removedWork = [] }: KeptWork, next: readonly WorkItem[]): KeptWork {
  const texts = new Map(workItems.map(({ id, text }) => [id, text]));
  const items = next.map((item) =>
    item.id.startsWith(WRITTEN) && texts.get(item.id) !== item.text
      ? { ...item, id: `${CHANGED}${workItemKey(item.id)}` }
      : item,
  );
  const left = new Set(items.map(({ id }) => workItemKey(id)));
  const gone = workItems.flatMap(({ id }) => (fromPlan(id) && !left.has(workItemKey(id)) ? [workItemKey(id)] : []));
  const removed = [...new Set([...removedWork, ...gone])];
  return { workItems: items, removedWork: removed.length ? removed : undefined };
}

/** The name of the line of a step about a bed or an area, short enough for an id. */
export const lineKey = (step: string, id: string | null, index?: number): string =>
  [step, (id ?? '').slice(0, NAMED_ID_LENGTH), index].filter((part) => part !== undefined).join(':');

/** The name of the line of a step that comes several times in its work, by its place among them. */
export const numberedLineKey = (step: string, index: number): string => `${step}:${index}`;

/** The step a line is named by: what `lineKey` or `numberedLineKey` was given first, or the whole name of a line that names nothing more. */
export const lineStep = (key: string): string => key.split(':')[0];

const fromPlan = (id: string) => id.startsWith(WRITTEN) || id.startsWith(CHANGED);
