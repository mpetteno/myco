/*
 * Renames a bed of a garden, through rename_garden_bed: on every day, and in every draft and plan
 * that calls it by the old name. The call names the latest record as the person saw it and a
 * request id, so a retry is safe and a stale version is refused. See docs/actual-state.md,
 * "Rename a bed".
 */

import type { BedRename } from '@/domain/gardens/bedRename';
import type { RecordWithScene } from '@/domain/records/records';
import { call } from '@/shared/supabase/database';
import { errorCodes } from '@/shared/supabase/errorCodes';

import { recordTexts } from './recordErrors';
import { recordWithSceneFromRow } from './recordRepository';

/**
 * Gives a bed its new name on every day and in every draft and plan that calls it by the old one.
 * `layout` is the latest record, as the person saw it: the answer is that record, renamed.
 */
export async function renameBed(
  layout: RecordWithScene,
  { bedId, name }: Omit<BedRename, 'was'>,
  requestId: string,
): Promise<RecordWithScene> {
  const data = await call(
    'rename_garden_bed',
    {
      p_garden_id: layout.gardenId,
      p_bed_id: bedId,
      p_seen_record_id: layout.id,
      p_seen_record_version: layout.version,
      p_request_id: requestId,
      p_name: name,
    },
    { oneRow: true, texts: { ...recordTexts, [errorCodes.invalidInput]: 'editor.bedNameInvalid' } },
  );
  return recordWithSceneFromRow(data);
}
