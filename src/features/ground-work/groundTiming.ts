import { dayInMonth, shiftDay } from '../garden-timeline/gardenTimeline';
import type { WorkReason } from './groundWork';

export function groundTiming(reason: WorkReason | undefined, anchorDate: string) {
  if (!reason || !anchorDate) return undefined;
  if (reason.key === 'monthly_feed') {
    const next = shiftDay(`${anchorDate.slice(0, 7)}-01`, 32);
    if (!next) return undefined;
    const day = dayInMonth(anchorDate, next.slice(0, 7));
    return day ? { start: day, end: day } : undefined;
  }
  if (reason.stage === 'at') return { start: anchorDate, end: anchorDate };
  if (reason.minDays === undefined || reason.maxDays === undefined) return undefined;
  const start = shiftDay(anchorDate, reason.stage === 'before' ? -reason.maxDays : reason.minDays);
  const end = shiftDay(anchorDate, reason.stage === 'before' ? -reason.minDays : reason.maxDays);
  return start && end ? { start, end } : undefined;
}
