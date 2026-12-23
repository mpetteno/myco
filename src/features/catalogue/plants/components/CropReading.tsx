import type { ReactNode } from 'react';

import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type {
  CropEditorActions,
  CropEditorRows,
  CropEditorView,
} from '@/features/catalogue/plants/types/cropEditorView';
import type { ReaderWords } from '@/features/catalogue/plants/utils/cropValues';
import { calendarValues, careValues, depthValues, detailValues } from '@/features/catalogue/plants/utils/cropValues';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { PhotoPreview } from '@/shared/photos/PhotoPreview';
import { faintText, fieldGroup } from '@/shared/ui/classNames';
import { Hint } from '@/shared/ui/Hint';
import { ValueList } from '@/shared/ui/ValueList';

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
      <CropEditorSection id="crop-details-heading" title={t('catalogue.details')}>
        <ValueList values={detailValues(view, words)} empty={nothing} />
        {typeof owner.photo_path === 'string' && (
          <PhotoPreview
            path={owner.photo_path}
            name={display.name('plant_cultivars', { ...owner, name: String(owner.name) })}
          />
        )}
      </CropEditorSection>
      <CropEditorSection id="crop-care-heading" title={t('catalogue.careGuidance')}>
        <ValueList values={careValues(view, words)} empty={nothing} />
      </CropEditorSection>
      <CropEditorSection id="crop-depths-heading" title={t('catalogue.label.planting_depths')}>
        <ValueList values={depthValues(rows.depths, words)} empty={nothing} />
      </CropEditorSection>
      <CropEditorSection id="crop-companions-heading" title={t('catalogue.companions')}>
        <CropRelationships table="companion_rules" rows={rows.companions} view={view} actions={actions} />
      </CropEditorSection>
      <CropEditorSection id="crop-rotation-heading" title={t('catalogue.label.rotation_rules')}>
        <CropRelationships table="rotation_rules" rows={rows.rotations} view={view} actions={actions} />
      </CropEditorSection>
      <CropEditorSection id="crop-calendar-heading" title={t('catalogue.label.growing_calendar')}>
        {rows.calendar.map((row, index) => (
          <div key={row.key} className={fieldGroup}>
            <p className="text-sm font-medium">
              {t('catalogue.activityNumber', { number: index + 1 })}
              {row.inherited && <span className={`font-normal ${faintText}`}> {t('catalogue.inherited')}</span>}
            </p>
            <ValueList values={calendarValues(row, view.references, words)} />
          </div>
        ))}
        {!rows.calendar.length && <Hint size="sm">{nothing}</Hint>}
      </CropEditorSection>
    </div>
  );
}
