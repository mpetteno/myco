/*
 * The calendar's and the phone's read-only preview of one day shown: its date and title, a
 * plant outcome's details, then the day's body as Actual state draws it (ShownStateBody), with
 * the preview's own bed and garden; a seedbed record shows its seedbed instead.
 */

import type { Activity } from '@/domain/activities/activities';
import { recordWords } from '@/domain/records/composterChange';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { actualStateWork } from '@/features/actual-state/utils/actualStateFocus';
import { shownScene, shownStateKey } from '@/features/actual-state/utils/shownState';
import type { ShownState } from '@/features/actual-state/utils/shownState';
import type { I18n } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatDay } from '@/shared/units/days';

import { PlantOutcomeDetails } from './PlantOutcomeDetails';
import { PreviewGarden } from './PreviewGarden';
import { ReadOnlyBed } from './ReadOnlyBed';
import { SeedbedRecordPreview } from './SeedbedRecordPreview';
import { ShownStateBody } from './ShownStateBody';

type Props = {
  shownState: ShownState;
  /** The bed to preview; without one, the bed of an area's work or of a plant outcome, else the garden. */
  bedId?: string;
  seedbedEvents?: readonly SeedbedEvent[];
};

/** A read-only preview of one day shown. */
export function ShownStatePreview({ shownState, bedId, seedbedEvents }: Props) {
  const { t, locale } = useI18n();
  const scene = shownScene(shownState);
  // Any shown state's activity, a seedbed record's or a work's too; the focus's activity is only a planned or recorded one's.
  const activity = shownState.kind === 'empty' ? undefined : shownState.activity;
  const outcome = shownState.kind === 'recorded' ? shownState.record.plantOutcome : undefined;
  const scopedBedId = bedId ?? previewBedId(shownState, activity);
  const bed = scene?.beds.find((item) => item.id === scopedBedId);
  const work = actualStateWork(shownState, seedbedEvents);
  const title = previewTitle(shownState, { t, locale });
  return (
    <section aria-label={t('workspace.preview')} className="flex min-h-0 min-w-0 flex-1 flex-col">
      <p
        className="shrink-0 truncate border-b border-amber-200 bg-amber-50 px-3 py-2 text-xs dark:border-amber-900 dark:bg-amber-950"
        title={title}
      >
        {t('workspace.preview')} ·{' '}
        {formatDay(outcome && shownState.kind === 'recorded' ? shownState.record.date : shownState.date, locale)}
        {title && ` · ${title}`}
      </p>
      {outcome && (
        <div className="shrink-0 p-2">
          <PlantOutcomeDetails
            outcome={outcome}
            notes={shownState.kind === 'recorded' ? shownState.record.notes : undefined}
          />
        </div>
      )}
      {shownState.kind === 'seedbed' ? (
        <SeedbedRecordPreview
          key={shownStateKey(shownState)}
          gardenId={shownState.activity.gardenId}
          activityId={shownState.activity.id}
          events={seedbedEvents}
        />
      ) : (
        <ShownStateBody
          shownState={shownState}
          work={work}
          scene={scene}
          bed={
            bed && (
              <ReadOnlyBed
                key={`${shownStateKey(shownState)}:${bed.id}`}
                bed={bed}
                transplant={work.transplant}
                areaId={activity?.areaId ?? outcome?.areaId}
              />
            )
          }
          garden={
            scene &&
            !scopedBedId && (
              <PreviewGarden
                key={shownStateKey(shownState)}
                scene={scene}
                day={shownState.date}
                gardenId={shownState.kind === 'recorded' ? shownState.record.gardenId : undefined}
              />
            )
          }
        />
      )}
    </section>
  );
}

// The bed a preview without a chosen bed shows: the bed of an area's work, or of a plant outcome.
function previewBedId(shownState: ShownState, activity: Activity | undefined): string | undefined {
  if (activity?.areaId) return activity.bedId;
  if (shownState.kind === 'recorded' && shownState.record.plantOutcome) return shownState.record.bedId;
  return undefined;
}

function previewTitle(shownState: ShownState, i18n: I18n): string | undefined {
  if (shownState.kind === 'recorded') return recordWords(shownState.record, i18n).title;
  if (shownState.kind === 'empty') return undefined;
  return shownState.activity.title;
}
