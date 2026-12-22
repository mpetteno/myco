/*
 * A recorded bed in the calendar's preview: the bed drawn read-only (useRecordedBed), with the
 * area aside below it, where an area is picked and its details read. The page's bed, with its
 * panel, its notes and its outcomes, is ShownBed.
 */

import { useState } from 'react';

import type { Bed } from '@/domain/layout/bed';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { useRecordedBed } from '@/features/actual-state/hooks/useRecordedBed';

import { RecordedAreaAside } from './RecordedAreaAside';
import { RecordedAreaDetails } from './RecordedAreaDetails';
import { RecordedBedCanvas } from './RecordedBedCanvas';

type Props = {
  bed: Bed;
  /** The seedbed record of a recorded transplant, whose changes the areas show. */
  transplant?: SeedbedEvent;
  /** The area the bed opens on. */
  areaId?: string;
};

/** A recorded bed, read-only, with its areas' details. */
export function ReadOnlyBed({ bed, transplant, areaId }: Props) {
  const recorded = useRecordedBed(bed, areaId, transplant);
  const [detailsOpen, setDetailsOpen] = useState(false);

  function selectArea(id: string | null, { openDetails = true }: { openDetails?: boolean } = {}) {
    recorded.select(id);
    if (openDetails && id !== null) setDetailsOpen(true);
  }

  const selection = { selectedId: recorded.selectedId, keyboard: false, onSelect: selectArea };
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordedBedCanvas bed={bed} plan={recorded.plan} selection={selection} camera={recorded.camera} />
      <RecordedAreaAside
        areas={recorded.plan.areas}
        selectedId={recorded.area?.id}
        open={detailsOpen}
        onToggle={() => setDetailsOpen(!detailsOpen)}
        onSelect={(id) => selectArea(id)}
      >
        {recorded.details && <RecordedAreaDetails {...recorded.details} />}
      </RecordedAreaAside>
    </div>
  );
}
