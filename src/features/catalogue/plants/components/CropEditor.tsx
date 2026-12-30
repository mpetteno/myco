import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import { CatalogueLoadState } from '@/features/catalogue/components/CatalogueLoadState';
import { TextEditsContext } from '@/features/catalogue/localization/hooks/textEditsContext';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useCropEditor } from '@/features/catalogue/plants/hooks/useCropEditor';
import { companionsSummary, rotationsSummary } from '@/features/catalogue/plants/utils/blockSummaries';
import { formText } from '@/features/catalogue/plants/utils/cropEditor';
import { draftTextEdits } from '@/features/catalogue/plants/utils/draftTexts';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { CheckedForm } from '@/shared/ui/CheckedForm';
import { Hint } from '@/shared/ui/Hint';

import { CropCalendarSection } from './CropCalendarSection';
import { CropCareRulesSection } from './CropCareRulesSection';
import { CropCareSection } from './CropCareSection';
import { CropDepthsSection } from './CropDepthsSection';
import { CropDetailsSection } from './CropDetailsSection';
import { CropEditorFooter } from './CropEditorFooter';
import { CropEditorHeading } from './CropEditorHeading';
import { CropEditorSection } from './CropEditorSection';
import { CropReading } from './CropReading';
import { CropRelationships } from './CropRelationships';

type Props = {
  cropId: string;
  cultivarId?: string;
  name: string;
  onBack: () => void;
  navigation?: (catalogue: PlantCatalogue) => ReactNode;
  onReady?: () => void;
};

/**
 * A crop's or a cultivar's page: the form of the whole entry for an administrator, its text for
 * a person who may only read it.
 */
export function CropEditor({ cropId, cultivarId, name, onBack, navigation, onReady }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  // The refs are taken out of what the hook answers: the compiler reads them only so.
  const {
    status,
    error,
    reload: retry,
    view,
    rows,
    actions,
    photo,
    save,
    dirty,
    formRef,
    check,
    headingRef,
    submit,
    discard,
  } = useCropEditor({ cropId, cultivarId, onReady });
  // Discard changes goes with the changes: the focus goes from it to the title, once the question has closed.
  const [discards, setDiscards] = useState(0);
  useEffect(() => {
    if (discards) headingRef.current?.focus({ preventScroll: true });
  }, [discards, headingRef]);
  if (status === 'missing')
    return (
      <CatalogueLoadState
        loading="catalogue.loadingReference"
        error={t('catalogue.entryUnavailable')}
        onBack={onBack}
      />
    );
  if (!view)
    return <CatalogueLoadState loading="catalogue.loadingReference" error={error} onBack={onBack} onRetry={retry} />;
  const { owner, catalogue, locked } = view;
  const table = cultivarId ? 'plant_cultivars' : 'crops';
  const shownName = display.field(table, { id: owner.id }, 'name', formText(owner.name ?? name));
  const heading = (
    <>
      <CropEditorHeading view={view} name={shownName} headingRef={headingRef} onBack={onBack} />
      {navigation && <fieldset disabled={locked}>{navigation(catalogue)}</fieldset>}
    </>
  );
  if (!view.admin)
    return (
      <CropReading view={view} rows={rows} actions={actions}>
        {heading}
      </CropReading>
    );
  return (
    <TextEditsContext value={draftTextEdits(view.draft, actions.changeText)}>
      <CheckedForm ref={formRef} check={check} onSubmit={submit} className="space-y-5 pb-3">
        {heading}
        {cultivarId && (
          <p className="rounded-lg bg-green-50 p-3 text-sm text-green-900 dark:bg-green-950 dark:text-green-200">
            {t('catalogue.inheritPageHint')}
          </p>
        )}
        <Hint size="sm">{t('translation.editHint')}</Hint>
        <CropDetailsSection view={view} actions={actions} photo={photo} />
        <CropCalendarSection view={view} rows={rows.calendar} actions={actions} />
        <CropEditorSection
          id="crop-rotation-heading"
          title={t('catalogue.label.rotation_rules')}
          summary={rotationsSummary(rows.rotations, view.family?.id, t)}
          description={t('catalogue.rotationPageHint')}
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
        <CropDepthsSection view={view} rows={rows.depths} actions={actions} />
        <CropCareSection view={view} actions={actions} />
        <CropCareRulesSection view={view} rows={rows.careRules} actions={actions} />
        <CropEditorFooter
          name={shownName}
          save={save}
          dirty={dirty}
          photoBlocked={photo.blocked}
          onDiscard={() => {
            discard();
            setDiscards((count) => count + 1);
          }}
        />
      </CheckedForm>
    </TextEditsContext>
  );
}
