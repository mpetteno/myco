import { areaCrops } from '@/domain/advice/groundHistory';
import { snapshotMulchMaterial } from '@/domain/catalogue/mulchCatalogue';
import { areaNumberList } from '@/domain/layout/areaOrder';
import type { PlanArea } from '@/domain/layout/areaPlan';
import { totalMulchEstimates } from '@/domain/layout/mulchEstimate';
import { MAX_MULCH_LAYERS, presentMulch, withLaidMulch } from '@/domain/layout/mulchPlan';
import type { LaidMulch, MulchLayer } from '@/domain/layout/mulchPlan';
import { mulchLayerProblems } from '@/domain/layout/planFieldProblems';
import { useCropMulchLines } from '@/features/catalogue/hooks/useCropMulchLines';
import { useMaterialLooks } from '@/features/catalogue/mulch-materials/hooks/useMaterialLooks';
import { MulchAdviceLines } from '@/features/layout-editor/area/components/MulchAdviceLines';
import { MulchLayerList } from '@/features/layout-editor/area/components/MulchLayerList';
import { useMulchOffer } from '@/features/layout-editor/area/hooks/useMulchOffer';
import type { MulchOffer } from '@/features/layout-editor/area/hooks/useMulchOffer';
import { mulchLayerActions } from '@/features/layout-editor/area/utils/mulchLayerActions';
import type { BedCatalogues } from '@/features/layout-editor/bed/hooks/useBedEditor';
import type { ChosenTogether, EnteredMulch } from '@/features/layout-editor/bed/hooks/useChosenTogether';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { faintText } from '@/shared/ui/classNames';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';

import { ChosenAreasField } from './ChosenAreasField';

type Props = {
  areas: readonly PlanArea[];
  together: ChosenTogether;
  catalogues: BedCatalogues;
  onLay: (ids: readonly string[], laid: LaidMulch) => void;
};

/** Layers of mulch for several areas: which areas, the layers, and what becomes of the mulch the areas have. */
export function SharedMulch({ areas, together, catalogues, onLay }: Props) {
  const { t, locale } = useI18n();
  const offer = useMulchOffer(catalogues.mulch);
  const looks = useMaterialLooks();
  const { ids, entered } = together;
  const { present } = entered.mulch;
  const enter = (values: Partial<EnteredMulch>) => together.enter({ mulch: { ...entered.mulch, ...values } });
  const chosen = areas.filter(({ id }) => ids.includes(id));
  // Whether the crops of the chosen areas are mulched at all, said before the layers.
  const advice = useCropMulchLines(chosen.filter(({ purpose }) => purpose !== 'green_manure').flatMap(areaCrops));
  const layers = entered.mulch.layers ?? firstLayers(areas, offer);
  if (!layers) return <Hint>{t(catalogues.loading ? 'editor.mulchLoading' : 'editor.mulchNoMaterials')}</Hint>;
  const laid = { layers, present };
  const results = chosen.map(({ mulch }) => ({ mulch, next: withLaidMulch(mulch, laid) }));
  const full = chosen.filter((_, index) => !results[index].next).map((area) => areas.indexOf(area) + 1);
  const unchanged = layers.length > 0 && chosen.length > 0 && results.every(({ mulch, next }) => next === mulch);
  const wrong = layers.some((layer) => mulchLayerProblems(layer).length > 0);
  return (
    <div className="space-y-4">
      <ChosenAreasField areas={areas} together={together} />
      {advice.length > 0 && (
        <p className={faintText}>
          <MulchAdviceLines lines={advice} />
        </p>
      )}
      <section className="space-y-3">
        <h3 className="text-sm font-medium">{t('editor.mulchLayers', { count: layers.length })}</h3>
        <MulchLayerList
          layers={layers}
          offer={offer}
          loading={catalogues.loading}
          actions={mulchLayerActions(layers, offer.available, (next) => enter({ layers: next }))}
          amountOf={(layer) =>
            totalMulchEstimates(
              chosen.map((area) => ({ ...area, mulch: [layer] })),
              looks,
            )[0]
          }
        />
      </section>
      {chosen.some(({ mulch }) => mulch.length > 0) && (
        <SelectField
          id="shared-mulch-present"
          label={t('editor.mulchPresent')}
          hint={present === 'keep' ? t('editor.mulchKeepHint') : undefined}
          value={present}
          values={presentMulch}
          onChoose={(value) => enter({ present: value })}
        >
          <option value="keep">{t('editor.mulchKeep')}</option>
          <option value="replace">{t('editor.mulchReplace')}</option>
        </SelectField>
      )}
      {!layers.length && <Hint>{t('editor.mulchNoLayers')}</Hint>}
      {full.length > 0 && (
        <Hint>{t('editor.mulchFull', { numbers: areaNumberList(full, locale), maximum: MAX_MULCH_LAYERS })}</Hint>
      )}
      {unchanged && <Hint>{t('editor.mulchUnchanged')}</Hint>}
      <Button
        disabled={!chosen.length || !layers.length || wrong || full.length > 0 || unchanged}
        onClick={() => {
          together.toggle('mulch');
          onLay(
            chosen.map(({ id }) => id),
            laid,
          );
        }}
      >
        {t('editor.applyToAreas', { count: chosen.length })}
      </Button>
    </div>
  );
}

// What the form starts from: the layers of the first area that has any, often those to lay on the
// others, else one of the first material. Undefined while there is no material.
function firstLayers(
  areas: readonly PlanArea[],
  { available, materials }: MulchOffer,
): readonly MulchLayer[] | undefined {
  const there = areas.find(({ mulch }) => mulch.length > 0);
  if (there) return there.mulch;
  const material = available.get(materials[0]?.id);
  return material && [{ id: 'first', material: snapshotMulchMaterial(material) }];
}
