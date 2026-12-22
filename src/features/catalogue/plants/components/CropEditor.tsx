import type { ReactNode } from 'react';

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import { CatalogueLoadState } from '@/features/catalogue/components/CatalogueLoadState';
import { useCropEditor } from '@/features/catalogue/plants/hooks/useCropEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';

import { CropCalendarSection } from './CropCalendarSection';
import { CropCareSection } from './CropCareSection';
import { CropDepthsSection } from './CropDepthsSection';
import { CropDetailsSection } from './CropDetailsSection';
import { CropEditorFooter } from './CropEditorFooter';
import { CropEditorHeading } from './CropEditorHeading';
import { CropEditorSection } from './CropEditorSection';
import { CropRelationships } from './CropRelationships';

type Props = {
  cropId: string;
  cultivarId?: string;
  name: string;
  onBack: () => void;
  navigation?: (catalogue: PlantCatalogue) => ReactNode;
  onReady?: () => void;
};

export function CropEditor({ cropId, cultivarId, name, onBack, navigation, onReady }: Props) {
  const { t } = useI18n();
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
    headingRef,
    submit,
    discard,
  } = useCropEditor({ cropId, cultivarId, onReady });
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
  return (
    <form ref={formRef} onSubmit={submit} className="space-y-5 pb-3">
      <CropEditorHeading view={view} name={name} headingRef={headingRef} onBack={onBack} />
      {navigation && <fieldset disabled={view.locked}>{navigation(view.catalogue)}</fieldset>}
      {cultivarId && (
        <p className="rounded-lg bg-green-50 p-3 text-sm text-green-900 dark:bg-green-950 dark:text-green-200">
          {t('catalogue.inheritPageHint')}
        </p>
      )}
      {view.admin && <Hint size="sm">{t('translation.editHint')}</Hint>}
      <CropDetailsSection view={view} actions={actions} photo={photo} />
      <CropCareSection view={view} actions={actions} />
      <CropDepthsSection view={view} rows={rows.depths} actions={actions} />
      <CropEditorSection id="crop-companions-heading" title={t('catalogue.companions')}>
        <CropRelationships table="companion_rules" rows={rows.companions} view={view} actions={actions} />
      </CropEditorSection>
      <CropEditorSection
        id="crop-rotation-heading"
        title={t('catalogue.label.rotation_rules')}
        description={t('catalogue.rotationPageHint')}
      >
        <CropRelationships table="rotation_rules" rows={rows.rotations} view={view} actions={actions} />
      </CropEditorSection>
      <CropCalendarSection view={view} rows={rows.calendar} actions={actions} />
      {view.admin && <CropEditorFooter save={save} dirty={dirty} photoBlocked={photo.blocked} onDiscard={discard} />}
    </form>
  );
}
