import { useContext, useState } from 'react';

import type { PatternRowArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { patternComponentColors } from '@/domain/layout/cropColors';
import type { PatternWarning } from '@/domain/layout/patternGeometry';
import { patternComponents } from '@/domain/layout/rowPattern';
import type { RowPattern } from '@/domain/layout/rowPattern';
import { addRowComponent } from '@/domain/layout/rowPatternEdits';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { BedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { CropColorContext } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { mixedCropColor } from '@/features/layout-editor/planting/utils/patternColors';
import { useDarkMode } from '@/shared/hooks/useDarkMode';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';

import { InRowSequenceFields } from './InRowSequenceFields';
import { PatternEntryFields } from './PatternEntryFields';
import { PlantClearanceFields } from './PlantClearanceFields';
import { PlantingAreaFields } from './PlantingAreaFields';
import { RowLayoutFields } from './RowLayoutFields';
import { SinglePatternSheet } from './SinglePatternSheet';

// The message that names each kind of gap that is narrower than recommended.
const GAP_LABELS = {
  'row-spacing': 'editor.rowGap',
  'transition-spacing': 'editor.cropGap',
  'plant-spacing': 'editor.plantGap',
} as const satisfies Record<PatternWarning['kind'], TranslationKey>;

export function RowPatternFields({ area, bed, editor }: { area: PatternRowArea; bed: Bed; editor: BedEditor }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const { draft } = editor,
    { pattern } = area,
    components = patternComponents(pattern);
  const dark = useDarkMode(),
    colors = patternComponentColors(pattern, useContext(CropColorContext));
  const colorFor = (id: string) => {
    const index = colors.get(id);
    return index === undefined ? undefined : mixedCropColor(index, dark);
  };
  const [confirmSingle, setConfirmSingle] = useState(false),
    [retained, setRetained] = useState('');
  const update = (pattern: RowPattern, extra: { rowSpacingCm?: number } = {}) =>
    draft.updateArea(area.id, { pattern, ...extra });
  const totals = editor.preview.counts[editor.rows.findIndex((row) => row.id === area.id)];
  const warnings = editor.preview.patterns?.warnings.filter((warning) => warning.areaId === area.id) ?? [];
  return (
    <div className="space-y-3">
      <RowLayoutFields area={area} onChange={(values) => draft.updateArea(area.id, values)} />
      <SelectField
        id="row-pattern"
        label={t('editor.pattern')}
        value={pattern.kind}
        onChange={(event) => {
          const kind = event.target.value as RowPattern['kind'];
          if (kind === 'single' && pattern.kind !== 'single') {
            setRetained(components[0].id);
            setConfirmSingle(true);
          } else draft.changePattern(kind);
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
          {pattern.plant.id ? display.plant(pattern.plant) : t('editor.chooseCrop')}
          {totals ? ` · ${t('editor.plants', { count: totals.plants })}` : ''}
        </div>
      )}
      {pattern.kind === 'single' && draft.catalogue && (
        <PlantingAreaFields
          area={area}
          crop={pattern}
          plan={draft.plan}
          bed={bed}
          catalogue={draft.catalogue}
          onPlant={draft.choosePlant}
          onPlantSpacing={(plantSpacingCm) => update({ ...pattern, plantSpacingCm })}
          onClearances={(values) => draft.updateArea(area.id, values)}
        />
      )}
      {pattern.kind !== 'single' && (
        <>
          <Hint>
            {t(sequenceHint(area.rowDirection, pattern.kind))} {t('editor.bedAxes')}
          </Hint>
          <ol className="space-y-3">
            {pattern.entries.map((entry, index) => (
              <PatternEntryFields
                key={entry.id}
                area={area}
                pattern={pattern}
                entry={entry}
                index={index}
                color={colorFor(entry.id)}
                plants={
                  totals?.components
                    ? (totals.components.find((component) => component.componentId === entry.id)?.plants ?? 0)
                    : undefined
                }
                editor={editor}
                onChange={update}
              />
            ))}
          </ol>
          <Button
            variant="secondary"
            disabled={pattern.entries.length >= 8}
            onClick={() => update(addRowComponent(area))}
          >
            {pattern.kind === 'in-row' ? t('editor.addSequenceCrop') : t('editor.addRowEntry')}
          </Button>
          {editor.preview.error && <ErrorText role="status">{t('editor.completePattern')}</ErrorText>}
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
            plan={draft.plan}
            bed={bed}
            onChange={(values) => draft.updateArea(area.id, values)}
          />
        </>
      )}
      {confirmSingle && (
        <SinglePatternSheet
          components={components}
          retained={retained}
          onRetain={setRetained}
          onConfirm={() => {
            draft.changePattern('single', retained);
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
