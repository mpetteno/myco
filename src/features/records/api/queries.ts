/*
 * The keys and queries of a garden's recorded history and its work. One query holds every
 * record of a garden, so the screens that read the history share one copy and one read; one
 * holds the garden's planned and recorded work; one holds the garden as its latest record left
 * it, keyed by that record's id and version, so a newer record is a read of its own; one
 * holds the garden's drafts, as the picker lists them; one holds a draft's review, as of a day
 * and of the history it was read after. A save made from the full calendar marks the work of
 * the other gardens out of date by `otherGardensWork`. See docs/architecture.md, "Loaded data".
 */

import { skipToken } from '@tanstack/react-query';
import type { Query as StoredQuery } from '@tanstack/react-query';

import type { ActivityReview } from '@/domain/activities/draftActivityPlan';
import type { DraftSource, GardenDraftSummary, PlannedTask } from '@/domain/activities/gardenTimeline';
import type { WorkEvent } from '@/domain/activities/workModel';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import type { Query } from '@/shared/types/query';

import { reviewDraftActivities } from './activityRepository';
import { listDrafts } from './draftRepository';
import { loadRecord, loadRecords } from './recordRepository';
import { loadGardensWork } from './taskRepository';

/** A garden's work: its planned and completed activities, and the events they and the records make. */
export type GardenWork = { readonly tasks: readonly PlannedTask[]; readonly events: readonly WorkEvent[] };

/** The key of every record of a garden. */
export const recordsKey = (gardenId: string) => ['garden', gardenId, 'records'] as const;

/** Every record of a garden, oldest first. */
export const recordsQuery = (gardenId: string): Query<GardenEventSnapshot[]> => ({
  queryKey: recordsKey(gardenId),
  queryFn: () => loadRecords(gardenId),
});

/** The key of a garden's work. */
export const workKey = (gardenId: string) => ['garden', gardenId, 'work'] as const;

/** Whether a query of the store holds the work of a garden other than `gardenId`. */
export const otherGardensWork =
  (gardenId: string) =>
  (query: StoredQuery): boolean => {
    const [scope, id, part, ...rest] = query.queryKey;
    return scope === 'garden' && part === 'work' && !rest.length && id !== gardenId;
  };

/** A garden's planned and recorded work. */
export const workQuery = (gardenId: string): Query<GardenWork> => ({
  queryKey: workKey(gardenId),
  queryFn: () => loadGardensWork([gardenId]),
});

/** The key of one record of a garden, at one version: the latest, as the workspace reads it. */
export const latestRecordKey = (gardenId: string, recordId: string, version: number) =>
  ['garden', gardenId, 'latest-record', recordId, String(version)] as const;

/** The garden as the record `recordId`, at `version`, left it. */
export const latestRecordQuery = (gardenId: string, recordId: string, version: number): Query<GardenEventSnapshot> => ({
  queryKey: latestRecordKey(gardenId, recordId, version),
  queryFn: () => loadRecord(gardenId, recordId),
});

/** The key of a garden's drafts. */
export const draftsKey = (gardenId: string) => ['garden', gardenId, 'drafts'] as const;

/** A garden's drafts, open and closed, as the picker lists them. */
export const draftsQuery = (gardenId: string): Query<readonly GardenDraftSummary[]> => ({
  queryKey: draftsKey(gardenId),
  queryFn: () => listDrafts(gardenId),
});

/**
 * What a draft would do to the garden, as of `today`, after the history `revision` names;
 * nothing without a draft. It is kept under the draft and version it is of, the day and the
 * revision.
 */
export const draftReviewQuery = (
  source: DraftSource | undefined,
  today: string,
  revision: string,
): Query<ActivityReview> => ({
  queryKey: [
    'garden',
    source?.garden.id ?? '',
    'draft-review',
    source?.draftId ?? '',
    String(source?.version ?? 0),
    today,
    revision,
  ],
  queryFn: source ? () => reviewDraftActivities(source) : skipToken,
});
