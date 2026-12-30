import type { PlanArea } from '@/domain/layout/areaPlan';
import type { PlanPreview } from '@/domain/layout/planPreview';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { SelectionStatus } from '@/features/layout-editor/drawing/components/SelectionStatus';
import { useI18n } from '@/shared/i18n/I18nProvider';

type Props = {
  areas: readonly PlanArea[];
  selectedId: string | null;
  /** What the preview counts in each area. */
  totals: PlanPreview['areas'];
};

/** The selected area as a screen reader hears it: its place in the bed, what grows in it, and its rows. */
export function AreaSelectionStatus({ areas, selectedId, totals }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const index = areas.findIndex((area) => area.id === selectedId);
  const area: PlanArea | undefined = areas[index];
  if (!area) return <SelectionStatus selectedId={null} text="" />;
  const details = [display.area(area, t)];
  if (area.kind === 'rows') details.push(t('editor.rows', { count: totals.get(area.id)?.rows ?? 0 }));
  if (area.kind === 'rows' && area.succession) details.push(t('editor.inTurnsCount', { turns: area.succession.turns }));
  if (area.kind === 'broadcast') details.push(t('editor.broadcast'));
  return (
    <SelectionStatus
      selectedId={area.id}
      text={t('editor.areaSelected', { number: index + 1, details: details.join(', ') })}
    />
  );
}
