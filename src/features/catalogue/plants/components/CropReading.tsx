import type { ReactNode } from 'react';

import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type {
  CropEditorActions,
  CropEditorRows,
  CropEditorView,
} from '@/features/catalogue/plants/types/cropEditorView';
import {
  activitySummary,
  calendarSummary,
  companionsSummary,
  depthsSummary,
  detailsSummary,
  guidanceSummary,
  rotationsSummary,
} from '@/features/catalogue/plants/utils/blockSummaries';
import type { ReaderWords } from '@/features/catalogue/plants/utils/cropValues';
import { calendarValues, careValues, depthValues, detailValues } from '@/features/catalogue/plants/utils/cropValues';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { PhotoPreview } from '@/shared/photos/PhotoPreview';
import { faintText } from '@/shared/ui/classNames';
import { Disclosure } from '@/shared/ui/Disclosure';
import { Hint } from '@/shared/ui/Hint';
import { ValueList } from '@/shared/ui/ValueList';

import { CareRulesReading } from './CareRulesReading';
import { CropEditorSection } from './CropEditorSection';
import { CropRelationships } from './CropRelationships';

type Props = {
  view: CropEditorView;
  rows: CropEditorRows;
  /** What the lists of linked plants would change: a reader's offer no change. */
  actions: CropEditorActions;
  /** The page's heading and its links. */
  children: ReactNode;
};

/** A crop's or a cultivar's page for a person who may only read the catalogue: the editor's parts, as text. */
export function CropReading({ view, rows, actions, children }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const words: ReaderWords = { t, display, locale };
  const { owner } = view;
  const nothing = t('catalogue.nothingRecorded');
  return (
    <div className="space-y-5 pb-3">
      {children}
      <CropEditorSection id="crop-details-heading" title={t('catalogue.details')} summary={detailsSummary(view, t)}>
        <ValueList values={detailValues(view, words)} empty={nothing} />
        {typeof owner.photo_path === 'string' && (
          <PhotoPreview
            path={owner.photo_path}
            name={display.name('plant_cultivars', { ...owner, name: String(owner.name) })}
          />
        )}
      </CropEditorSection>
      <CropEditorSection
        id="crop-calendar-heading"
        title={t('catalogue.label.growing_calendar')}
        summary={calendarSummary(rows.calendar, t)}
      >
        {rows.calendar.map((row, index) => (
          <Disclosure
            key={row.key}
            title={
              <>
                {t('catalogue.activityNumber', { number: index + 1 })}
                {row.inherited && <span className={`font-normal ${faintText}`}> {t('catalogue.inherited')}</span>}
              </>
            }
            description={activitySummary(row, t, locale)}
          >
            <ValueList values={calendarValues(row, view.references, words)} />
          </Disclosure>
        ))}
        {!rows.calendar.length && <Hint size="sm">{nothing}</Hint>}
      </CropEditorSection>
      <CropEditorSection
        id="crop-rotation-heading"
        title={t('catalogue.label.rotation_rules')}
        summary={rotationsSummary(rows.rotations, view.family?.id, t)}
      >
        <CropRelationships table="rotation_rules" rows={rows.rotations} view={view} actions={actions} />
      </CropEditorSection>
      <CropEditorSection
        id="crop-companions-heading"
        title={t('catalogue.companions')}
        summary={companionsSummary(rows.companions, t)}
      >
        <CropRelationships table="companion_rules" rows={rows.companions} view={view} actions={actions} />
      </CropEditorSection>
      <CropEditorSection
        id="crop-depths-heading"
        title={t('catalogue.label.planting_depths')}
        summary={depthsSummary(rows.depths, t)}
      >
        <ValueList values={depthValues(rows.depths, words)} empty={nothing} />
      </CropEditorSection>
      <CropEditorSection id="crop-care-heading" title={t('catalogue.careGuidance')} summary={guidanceSummary(view, t)}>
        <ValueList values={careValues(view, words)} empty={nothing} />
      </CropEditorSection>
      <CareRulesReading rows={rows.careRules} rules={view.references.care_rules} />
    </div>
  );
}
