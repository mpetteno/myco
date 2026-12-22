import { useState } from 'react';

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { PatternRowArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import type { PatternWarning } from '@/domain/layout/planPreviewRows';
import { MAX_ROW_COMPONENTS, patternComponents, rowPatternKinds } from '@/domain/layout/rowPattern';
import type { RowPattern } from '@/domain/layout/rowPattern';
import { addRowComponent } from '@/domain/layout/rowPatternEdits';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { BedPlanActions, BedPlanView } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { useCropColor } from '@/features/layout-editor/planting/hooks/CropColorIndexContext';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';

import { InRowSequenceFields } from './InRowSequenceFields';
import { PatternComponentFields } from './PatternComponentFields';
import { PlantClearanceFields } from './PlantClearanceFields';
import { RowLayoutFields } from './RowLayoutFields';
import { SingleCropRowFields } from './SingleCropRowFields';
import { SinglePatternSheet } from './SinglePatternSheet';

// The message that names each kind of gap that is narrower than recommended.
const GAP_LABELS = {
  'row-spacing': 'editor.rowGap',
  'transition-spacing': 'editor.cropGap',
  'plant-spacing': 'editor.plantGap',
} as const satisfies Record<PatternWarning['kind'], TranslationKey>;

type Props = { area: PatternRowArea; bed: Bed; plan: BedPlanView; catalogue: PlantCatalogue; act: BedPlanActions };

/** How a row area is planted: its rows, its pattern, each entry's crop and gaps, and its clearances. */
export function RowPatternFields({ area, bed, plan, catalogue, act }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const { pattern } = area,
    components = patternComponents(pattern);
  const cropColor = useCropColor();
  const colorFor = (id: string) => {
    const entry = components.find((item) => item.id === id);
    return entry && cropColor(entry.crop);
  };
  const [confirmSingle, setConfirmSingle] = useState(false),
    [keptComponentId, setKeptComponentId] = useState('');
  const update = (pattern: RowPattern, extra: { rowSpacingCm?: number } = {}) =>
    act.updateArea(area.id, { pattern, ...extra });
  const totals = plan.preview.areas.get(area.id);
  const warnings = totals?.warnings ?? [];
  return (
    <div className="space-y-3">
      <RowLayoutFields area={area} onChange={(values) => act.updateArea(area.id, values)} />
      <SelectField
        id="row-pattern"
        label={t('editor.pattern')}
        value={pattern.kind}
        values={rowPatternKinds}
        onChoose={(kind) => {
          if (kind === 'single' && pattern.kind !== 'single') {
            setKeptComponentId(components[0].id);
            setConfirmSingle(true);
          } else act.changePattern(kind);
        }}
      >
        <option value="single">{t('editor.singleCrop')}</option>
        <option value="alternating">{t('editor.alternatingRows')}</option>
        <option value="in-row">{t('editor.inRow')}</option>
      </SelectField>
      {pattern.kind === 'in-row' && <InRowSequenceFields pattern={pattern} colorFor={colorFor} onChange={update} />}
      {pattern.kind === 'single' && (
        <div className="flex items-center gap-2 text-sm font-semibold">
          <span
            aria-hidden="true"
            className="h-3 w-3 shrink-0 rounded-full"
            style={{ backgroundColor: colorFor('single') }}
          />
          {pattern.crop.id ? display.crop(pattern.crop) : t('editor.chooseCrop')}
          {totals ? ` · ${t('editor.plants', { count: totals.plants })}` : ''}
        </div>
      )}
      {pattern.kind === 'single' && (
        <SingleCropRowFields
          area={area}
          crop={pattern}
          plan={plan.areaPlan}
          bed={bed}
          catalogue={catalogue}
          onCrop={act.chooseCrop}
          onPlantSpacing={(plantSpacingCm) => update({ ...pattern, plantSpacingCm })}
          onClearances={(values) => act.updateArea(area.id, values)}
        />
      )}
      {pattern.kind !== 'single' && (
        <>
          <Hint>
            {t(sequenceHint(area.rowDirection, pattern.kind))} {t('editor.bedAxes')}
          </Hint>
          <ol className="space-y-3">
            {pattern.components.map((entry, index) => (
              <PatternComponentFields
                key={entry.id}
                area={area}
                pattern={pattern}
                component={entry}
                index={index}
                color={colorFor(entry.id)}
                plants={
                  totals
                    ? (totals.components.find((component) => component.componentId === entry.id)?.plants ?? 0)
                    : undefined
                }
                catalogue={catalogue}
                onChange={update}
              />
            ))}
          </ol>
          <Button
            variant="secondary"
            disabled={pattern.components.length >= MAX_ROW_COMPONENTS}
            onClick={() => update(addRowComponent(area))}
          >
            {pattern.kind === 'in-row' ? t('editor.addSequenceCrop') : t('editor.addRowEntry')}
          </Button>
          {plan.preview.error && <ErrorText role="status">{t('editor.completePattern')}</ErrorText>}
          {[
            ...new Map(
              warnings.map((warning) => [`${warning.kind}:${warning.actualCm}:${warning.recommendedCm}`, warning]),
            ).entries(),
          ].map(([key, warning]) => (
            <ErrorText key={key} role="status">
              {t('editor.gapWarning', {
                kind: t(GAP_LABELS[warning.kind]),
                actual: warning.actualCm,
                recommended: warning.recommendedCm,
              })}
            </ErrorText>
          ))}
          <PlantClearanceFields
            area={area}
            plan={plan.areaPlan}
            bed={bed}
            onChange={(values) => act.updateArea(area.id, values)}
          />
        </>
      )}
      {confirmSingle && (
        <SinglePatternSheet
          components={components}
          keptComponentId={keptComponentId}
          onKeep={setKeptComponentId}
          onConfirm={() => {
            act.changePattern('single', keptComponentId);
            setConfirmSingle(false);
          }}
          onClose={() => setConfirmSingle(false)}
        />
      )}
    </div>
  );
}

// Which side of the bed a mixed pattern starts from, by row direction and pattern kind.
function sequenceHint(rowDirection: PatternRowArea['rowDirection'], kind: RowPattern['kind']): TranslationKey {
  const inRow = kind === 'in-row';
  if (rowDirection === 'width') return inRow ? 'editor.plantsLeft' : 'editor.sequenceTop';
  return inRow ? 'editor.plantsTop' : 'editor.sequenceLeft';
}
