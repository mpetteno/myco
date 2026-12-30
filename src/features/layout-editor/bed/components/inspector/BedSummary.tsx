import { mulchedAreas } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { livingPlants, plantTotalsByCrop } from '@/domain/layout/planPreview';
import type { BedPlanView } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { fieldProblemName } from '@/features/layout-editor/bed/utils/fieldProblemNames';
import { MulchEstimateSummary } from '@/features/layout-editor/mulch/components/MulchEstimateSummary';
import { MulchTypesSummary } from '@/features/layout-editor/mulch/components/MulchTypesSummary';
import { AreasSummary } from '@/features/layout-editor/planting/components/AreasSummary';
import { CompanionsSummary } from '@/features/layout-editor/planting/components/CompanionsSummary';
import { PlantsByCrop } from '@/features/layout-editor/planting/components/PlantsByCrop';
import { RelativesSummary } from '@/features/layout-editor/planting/components/RelativesSummary';
import { messageText } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { summaryBox } from '@/shared/ui/classNames';
import { ErrorText } from '@/shared/ui/ErrorText';
import { formatArea } from '@/shared/units/area';
import { formatSize } from '@/shared/units/length';

import { DeleteAllAreas } from './DeleteAllAreas';

type Props = {
  bed: Bed;
  plan: BedPlanView;
  /** Guards removing every area. */
  removeDisabled: boolean;
  onRemoveAll: () => void;
};

/** The bed's summary: its surface and areas, the plants by crop, each area, how the crops stand together, and the mulch. */
export function BedSummary({ bed, plan, removeDisabled, onRemoveAll }: Props) {
  const { t, locale } = useI18n();
  const { areaPlan, rows, preview, companions, relatives, validationError, fieldProblem } = plan;
  const surface = bed.widthCm * bed.lengthCm,
    assigned = areaPlan.areas.reduce((total, area) => total + area.widthCm * area.lengthCm, 0);
  return (
    <div className="space-y-4 text-sm">
      <p className="font-medium">
        {bed.name} · {formatSize(bed, locale)}
      </p>
      <dl className={summaryBox}>
        <div className="flex justify-between gap-3">
          <dt>{t('editor.bedSurface')}</dt>
          <dd>{formatArea(surface, locale)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>{t('editor.areas')}</dt>
          <dd>{areaPlan.areas.length}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>{t('editor.assignedAreas')}</dt>
          <dd>{formatArea(assigned, locale)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>{t('editor.outsideAreas')}</dt>
          <dd>{formatArea(Math.max(0, surface - assigned), locale)}</dd>
        </div>
      </dl>
      {!areaPlan.areas.length && <p>{t('editor.noAreas')}</p>}
      <ErrorText role="alert">
        {validationError &&
          (fieldProblem
            ? t('editor.invalidQuantitiesField', {
                area: areaPlan.areas.indexOf(fieldProblem.area) + 1,
                field: messageText(t, fieldProblemName(fieldProblem)),
              })
            : t('editor.invalidQuantities'))}
      </ErrorText>
      {!validationError && rows.length > 0 && (
        <section aria-label={t('editor.plantsByType')} className="space-y-2">
          <h3 className="font-semibold">{t('editor.plantsByType')}</h3>
          <p role="status">
            {t('editor.plants', { count: livingPlants(preview.points) })} ·{' '}
            {t('editor.rows', { count: [...preview.areas.values()].reduce((sum, area) => sum + area.rows, 0) })}
          </p>
          <PlantsByCrop totals={plantTotalsByCrop(preview)} showAreas />
        </section>
      )}
      {areaPlan.areas.length > 0 && (
        <AreasSummary plan={areaPlan} bed={bed} preview={validationError ? undefined : preview} />
      )}
      {!validationError && <CompanionsSummary companions={companions} />}
      {!validationError && <RelativesSummary relatives={relatives} />}
      <MulchTypesSummary areas={areaPlan.areas} />
      <MulchEstimateSummary areas={mulchedAreas(areaPlan)} />
      {!plan.selected && areaPlan.areas.length > 0 && (
        <DeleteAllAreas bedName={bed.name} disabled={removeDisabled} onDelete={onRemoveAll} />
      )}
    </div>
  );
}
