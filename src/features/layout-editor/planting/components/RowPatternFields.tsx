import { useContext, useState } from 'react';

import type { PatternRowArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { patternComponentColors } from '@/domain/layout/cropColors';
import { ceilToGridCm } from '@/domain/layout/garden';
import { inRowComponentIndex, patternComponents } from '@/domain/layout/rowPattern';
import type { InRowSequence, RowPattern } from '@/domain/layout/rowPattern';
import { addRowComponent, removeRowComponent, reorderRowComponent } from '@/domain/layout/rowPatternEdits';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { BedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { CropColorContext } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { mixedCropColor } from '@/features/layout-editor/planting/utils/patternColors';
import { useDarkMode } from '@/shared/hooks/useDarkMode';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { fieldGroup } from '@/shared/ui/classNames';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { NumberField } from '@/shared/ui/NumberField';
import { SMALLEST_POSITIVE_AMOUNT } from '@/shared/ui/numberInput';
import { SelectField } from '@/shared/ui/SelectField';
import { Sheet } from '@/shared/ui/Sheet';

import { CropCultivarFields } from './CropCultivarFields';
import { PlantClearanceFields } from './PlantClearanceFields';
import { PlantingAreaFields } from './PlantingAreaFields';
import { RowLayoutFields } from './RowLayoutFields';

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
  const update = (pattern: RowPattern, extra = {}) => draft.updateArea(area.id, { pattern, ...extra });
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
      {pattern.kind === 'in-row' && (
        <>
          <SelectField
            id="in-row-sequence"
            label={t('editor.arrangement')}
            value={pattern.sequence}
            onChange={(event) => update({ ...pattern, sequence: event.target.value as InRowSequence })}
          >
            <option value="repeat">{t('editor.repeat')}</option>
            <option value="shifted">{t('editor.shifted')}</option>
            <option value="mirrored">{t('editor.mirrored')}</option>
          </SelectField>
          <div
            aria-label={t('editor.sequenceExample')}
            className="rounded-lg bg-stone-100 p-3 text-sm dark:bg-stone-800"
          >
            <ul aria-label={t('editor.cropColors')} className="flex flex-wrap gap-x-3 gap-y-1">
              {components.map((entry, index) => (
                <li key={entry.id} className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: colorFor(entry.id) }}
                  />
                  {String.fromCharCode(65 + index)}:{' '}
                  {entry.plant.id ? display.plant(entry.plant) : t('editor.chooseCrop')}
                </li>
              ))}
            </ul>
            <pre className="mt-2 font-mono font-semibold whitespace-pre-wrap">
              {Array.from({ length: 3 }, (_, row) => (
                <span key={row}>
                  {Array.from({ length: Math.min(16, components.length * 2) }, (_, column) => {
                    const index = inRowComponentIndex(pattern.sequence, row, column, components.length);
                    return (
                      <span key={column} style={{ color: colorFor(components[index].id) }}>
                        {column ? ' ' : ''}
                        {String.fromCharCode(65 + index)}
                      </span>
                    );
                  })}
                  {row < 2 ? '\n' : ''}
                </span>
              ))}
            </pre>
          </div>
          <Hint>
            {t('editor.inRowHelp', {
              gap: components.every((entry) => entry.plantSpacingCm > 0)
                ? t('editor.gridGap', {
                    gap: ceilToGridCm(Math.max(...components.map((entry) => entry.plantSpacingCm))),
                  })
                : '',
            })}
          </Hint>
        </>
      )}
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
            {area.rowDirection === 'width'
              ? pattern.kind === 'in-row'
                ? t('editor.plantsLeft')
                : t('editor.sequenceTop')
              : pattern.kind === 'in-row'
                ? t('editor.plantsTop')
                : t('editor.sequenceLeft')}{' '}
            {t('editor.bedAxes')}
          </Hint>
          <ol className="space-y-3">
            {pattern.entries.map((entry, index) => (
              <li key={entry.id} className={fieldGroup}>
                <p className="flex items-center gap-2 text-sm font-semibold">
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: colorFor(entry.id) }}
                  />
                  {pattern.kind === 'in-row' ? t('editor.sequenceEntry') : t('editor.rowEntry')} {index + 1}
                  {totals?.components
                    ? ` · ${t('editor.plants', { count: totals.components.find((component) => component.componentId === entry.id)?.plants ?? 0 })}`
                    : ''}
                </p>
                {draft.catalogue && (
                  <CropCultivarFields
                    searchable
                    catalogue={draft.catalogue}
                    idPrefix={`pattern-${entry.id}`}
                    plant={entry.plant.id ? entry.plant : undefined}
                    onPlant={(key) => {
                      const plant = draft.plantFor(key);
                      if (!plant) return;
                      const entries = pattern.entries.map((item) =>
                        item.id === entry.id ? { ...item, plant, plantSpacingCm: plant.plantSpacingCm ?? 0 } : item,
                      );
                      const next = { ...pattern, entries };
                      const rowSpacingCm =
                        area.rowSpacingCm > 0
                          ? area.rowSpacingCm
                          : entries.every((item) => item.plant.id && item.plant.rowSpacingCm !== null)
                            ? Math.max(...entries.map((item) => item.plant.rowSpacingCm!))
                            : 0;
                      update(next, { rowSpacingCm });
                    }}
                  />
                )}
                <div className="flex items-end gap-2">
                  <NumberField
                    id={`pattern-spacing-${entry.id}`}
                    label={t('editor.betweenPlants')}
                    required
                    min={SMALLEST_POSITIVE_AMOUNT}
                    step="any"
                    value={entry.plantSpacingCm || ''}
                    onChange={(event) => {
                      const entries = pattern.entries.map((item) =>
                        item.id === entry.id ? { ...item, plantSpacingCm: Number(event.target.value) } : item,
                      );
                      update({ ...pattern, entries });
                    }}
                  />
                  <Button
                    variant="secondary"
                    disabled={!entry.plant.plantSpacingCm}
                    aria-label={t('editor.resetEntrySpacing', { number: index + 1 })}
                    onClick={() => {
                      const entries = pattern.entries.map((item) =>
                        item.id === entry.id ? { ...item, plantSpacingCm: entry.plant.plantSpacingCm! } : item,
                      );
                      update({ ...pattern, entries });
                    }}
                  >
                    {t('editor.reset')}
                  </Button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <Button
                    variant="secondary"
                    disabled={index === 0}
                    aria-label={t('editor.moveEntryEarlier', { number: index + 1 })}
                    onClick={() => update(reorderRowComponent(pattern, index, -1))}
                  >
                    {t('editor.earlier')}
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={index === pattern.entries.length - 1}
                    aria-label={t('editor.moveEntryLater', { number: index + 1 })}
                    onClick={() => update(reorderRowComponent(pattern, index, 1))}
                  >
                    {t('editor.later')}
                  </Button>
                  <Button
                    variant="danger"
                    disabled={pattern.entries.length <= 2}
                    aria-label={t('editor.removeEntry', { number: index + 1 })}
                    onClick={() => update(removeRowComponent(area, index))}
                  >
                    {t('editor.remove')}
                  </Button>
                </div>
              </li>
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
                kind:
                  warning.kind === 'row-spacing'
                    ? t('editor.rowGap')
                    : warning.kind === 'transition-spacing'
                      ? t('editor.cropGap')
                      : t('editor.plantGap'),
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
        <Sheet title={t('editor.useSingle')} onClose={() => setConfirmSingle(false)}>
          <div className="space-y-4">
            <p>{t('editor.singleConversionHelp')}</p>
            <SelectField
              id="pattern-retained-crop"
              label={t('editor.retainCrop')}
              value={retained}
              onChange={(event) => setRetained(event.target.value)}
            >
              {components.map((entry, index) => (
                <option key={entry.id} value={entry.id}>
                  {index + 1}. {entry.plant.id ? display.plant(entry.plant) : t('editor.chooseCrop')}
                </option>
              ))}
            </SelectField>
            <Button
              onClick={() => {
                draft.changePattern('single', retained);
                setConfirmSingle(false);
              }}
            >
              {t('editor.useSelectedCrop')}
            </Button>
            <Button variant="secondary" onClick={() => setConfirmSingle(false)}>
              {t('editor.keepMixed')}
            </Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
