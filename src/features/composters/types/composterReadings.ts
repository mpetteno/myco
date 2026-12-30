/*
 * A composter's fill readings as the screens hold them: one reading, a page of them newest first,
 * and the recorded layout a reading is made against. The repository reads and writes them.
 * See docs/saved-gardens.md, "Composters".
 */

import type { FillLevel } from '@/domain/layout/composter';

/** One fill level recorded on a day; `order` places it among the readings of that day. */
export type ComposterReading = { id: string; order: number; percent: FillLevel; recordedAt: string };

/** A page of readings, newest first, and whether older ones remain. */
export type FillPage = { readings: readonly ComposterReading[]; hasMore: boolean };

/** The recorded layout a reading or a composter change is made against. */
export type RecordedLayout = { id: string; version: number };
