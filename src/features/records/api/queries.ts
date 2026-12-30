/*
 * The keys and queries of a garden's recorded history and its work. One query holds every
 * record of a garden, so the screens that read the history share one copy and one read; one
 * holds the garden's planned and recorded work; one holds the areas an activity was planned on,
 * keyed by the activity's version; one holds the paths of the photos of that work; one holds the
 * garden as its latest record left it, keyed by that record's id and version, so a newer record
 * is a read of its own; one holds the garden's drafts, as their list shows them; one holds the
 * turns those drafts plant the garden's areas in, keyed by each draft's id, version and closing as
 * the list has them, so a draft saved, closed, reopened or deleted is a read of its own. A save
 * made from the full calendar marks the work of the other gardens out of date by
 * `otherGardensWork`.
 * See docs/architecture.md, "Loaded data".
 */

import { skipToken } from '@tanstack/react-query';
import type { Query as StoredQuery } from '@tanstack/react-query';

import type { Activity, ListedActivity } from '@/domain/activities/activities';
import type { NumberedArea } from '@/domain/activities/amendments';
import type { DraftListItem } from '@/domain/activities/drafts';
import { bedAreas } from '@/domain/activities/preparationAmendments';
import type { WorkPhotos } from '@/domain/calendar/workPhotos';
import type { GardenTurns } from '@/domain/layout/succession';
import type { ListedRecord, RecordWithScene } from '@/domain/records/records';
import type { Query } from '@/shared/types/query';

import { loadGardensWork } from './activityListRepository';
import { loadActivity } from './activityRepository';
import { listDrafts, loadGardenTurns } from './draftRepository';
import { loadRecord, loadRecords } from './recordRepository';
import { loadWorkPhotos } from './workPhotoRepository';

/** A garden's work: its activities, and its records without their scene. */
export type GardenWork = { readonly activities: readonly Activity[]; readonly records: readonly ListedRecord[] };

/** The key of every record of a garden. */
export const recordsKey = (gardenId: string) => ['garden', gardenId, 'records'] as const;

/** Every record of a garden, oldest first. */
export const recordsQuery = (gardenId: string): Query<RecordWithScene[]> => ({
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

/**
 * The areas of the bed `activity` was planned on, as its draft drew them; null when no draft
 * planned it. Keyed by the activity's version, so an activity changed since is a read of its own.
 */
export const plannedAreasQuery = ({
  id,
  gardenId,
  bedId,
  version,
}: Pick<ListedActivity, 'id' | 'gardenId' | 'bedId' | 'version'>): Query<readonly NumberedArea[] | null> => ({
  queryKey: plannedAreasKey(gardenId, id, version),
  queryFn: async () => {
    const { plannedSnapshot } = await loadActivity(id);
    return plannedSnapshot ? bedAreas(plannedSnapshot, bedId) : null;
  },
});

/** The key of the photos of a garden's work. */
export const workPhotosKey = (gardenId: string) => ['garden', gardenId, 'work-photos'] as const;

/** The path of each photo of a garden's work. */
export const workPhotosQuery = (gardenId: string): Query<WorkPhotos> => ({
  queryKey: workPhotosKey(gardenId),
  queryFn: () => loadWorkPhotos(gardenId),
});

/** The key of one record of a garden, at one version: the latest, as the workspace reads it. */
export const latestRecordKey = (gardenId: string, recordId: string, version: number) =>
  ['garden', gardenId, 'latest-record', recordId, String(version)] as const;

/** The garden as the record `recordId`, at `version`, left it. */
export const latestRecordQuery = (gardenId: string, recordId: string, version: number): Query<RecordWithScene> => ({
  queryKey: latestRecordKey(gardenId, recordId, version),
  queryFn: () => loadRecord(gardenId, recordId),
});

/** The key of a garden's drafts. */
export const draftsKey = (gardenId: string) => ['garden', gardenId, 'drafts'] as const;

/** A garden's drafts, open and closed, as their list shows them. */
export const draftsQuery = (gardenId: string): Query<readonly DraftListItem[]> => ({
  queryKey: draftsKey(gardenId),
  queryFn: () => listDrafts(gardenId),
});

/**
 * The turns the drafts of a garden plant its areas in, by area id, for the drafts as their list
 * shows them: a draft saved, closed, reopened or deleted since is a read of its own. A garden
 * without drafts has no turns, and reads nothing.
 */
export const gardenTurnsQuery = (gardenId: string, drafts: readonly DraftListItem[]): Query<GardenTurns> => ({
  queryKey: gardenTurnsKey(gardenId, drafts),
  queryFn: drafts.length ? () => loadGardenTurns(gardenId) : skipToken,
});

// The key of the areas an activity was planned on, at one version of the activity.
const plannedAreasKey = (gardenId: string, activityId: string, version: number) =>
  ['garden', gardenId, 'planned-areas', activityId, String(version)] as const;

// The key of the turns of a garden's drafts, as the drafts stand: each by its id, its version and
// when it was closed, in the order of their ids, so the order of the list changes nothing.
const gardenTurnsKey = (gardenId: string, drafts: readonly DraftListItem[]) =>
  [
    'garden',
    gardenId,
    'turns',
    drafts
      .map(({ id, version, closedAt }) => `${id}:${version}:${closedAt ?? ''}`)
      .sort()
      .join(' '),
  ] as const;
