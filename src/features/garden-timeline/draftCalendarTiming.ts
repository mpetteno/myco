import { parseDay } from '../history/gardenHistory';
import type { DateRange } from '../suggestions/activityTiming';
import { shiftDay } from './gardenTimeline';

export function sharedSowingDates(destinations: { date?: string; window?: DateRange }[]) {
  const anchors = destinations.flatMap(({ date }) => date && parseDay(date) ? [date] : []).sort();
  const waiting = anchors.length !== destinations.length;
  const latest = anchors.length ? shiftDay(anchors[0], -1) ?? undefined : undefined;
  const windows = destinations.flatMap(({ window }) => window ? [window] : []);
  const start = windows.map(window => window.start).sort().at(-1);
  const end = windows.map(window => window.end).sort()[0];
  return { anchors, waiting, latest, window: !waiting && windows.length === destinations.length && start && end && start <= end
    ? { start, end } : undefined };
}

