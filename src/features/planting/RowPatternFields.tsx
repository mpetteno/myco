import { useContext, useState } from 'react';

import { useDarkMode } from '../../shared/hooks/useDarkMode';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { NumberField } from '../../shared/ui/NumberField';
import { SelectField } from '../../shared/ui/SelectField';
import { Sheet } from '../../shared/ui/Sheet';
import { addRowComponent, removeRowComponent, reorderRowComponent, rowPattern } from '../area-editor/rowPatternEdits';
import type { EditableRow } from '../area-editor/rowPatternEdits';
import type { useBedEditor } from '../bed-editor/useBedEditor';
import type { Bed } from '../beds/bed';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { CropColorContext } from './CropColorContext';
import { CropCultivarFields } from './CropCultivarFields';
import { mixedCropColor, patternComponentColors } from './patternColors';
import { PlantClearanceFields } from './PlantClearanceFields';
import { PlantingAreaFields } from './PlantingAreaFields';
import { RowLayoutFields } from './RowLayoutFields';
import { gridDistance, inRowComponentIndex, patternComponents } from './rowPattern';
import type { InRowSequence, RowPattern } from './rowPattern';

export function RowPatternFields({
  area,
  bed,
  editor,
}: {
  area: EditableRow;
  bed: Bed;
  editor: ReturnType<typeof useBedEditor>;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const { draft } = editor,
    pattern = rowPattern(area),
    components = patternComponents(pattern);
  const dark = useDarkMode(),
    colors = patternComponentColors(pattern, useContext(CropColorContext));
  const colorFor = (id: string) => {
    const index = colors.get(id);
    return index === undefined ? undefined : mixedCropColor(index, dark);
  };
  const [confirmSingle, setConfirmSingle] = useState(false),
    [retained, setRetained] = useState('');
  const projected = editor.rows.areas.find((row) => row.id === area.id)!;
  const update = (pattern: RowPattern, extra = {}) => draft.updateArea(area.id, { pattern, ...extra });
  const totals = editor.preview.counts[editor.rows.areas.findIndex((row) => row.id === area.id)];
  const warnings = editor.preview.patterns?.warnings.filter((warning) => warning.areaId === area.id) ?? [];
  return (
    <div className="space-y-3">
      <RowLayoutFields area={projected} onChange={(values) => draft.updateArea(area.id, values)} />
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
          <p className="text-xs text-stone-600 dark:text-stone-400">
            {t('editor.inRowHelp', {
              gap: components.every((entry) => entry.plantSpacingCm > 0)
                ? t('editor.gridGap', {
                    gap: gridDistance(Math.max(...components.map((entry) => entry.plantSpacingCm))),
                  })
                : '',
            })}
          </p>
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
          showRowLayout={false}
          area={projected}
          plan={{ ...editor.rows, version: 5 }}
          bed={bed}
          catalogue={draft.catalogue}
          onPlant={draft.choosePlant}
          onChange={(values) => {
            if (!('pattern' in area)) draft.updateArea(area.id, values);
            else {
              const { plantSpacingCm, ...common } = values;
              draft.updateArea(area.id, {
                ...common,
                ...(plantSpacingCm !== undefined ? { pattern: { ...pattern, plantSpacingCm } } : {}),
              });
            }
          }}
        />
      )}
      {pattern.kind !== 'single' && (
        <>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            {area.rowDirection === 'width'
              ? pattern.kind === 'in-row'
                ? t('editor.plantsLeft')
                : t('editor.sequenceTop')
              : pattern.kind === 'in-row'
                ? t('editor.plantsTop')
                : t('editor.sequenceLeft')}{' '}
            {t('editor.bedAxes')}
          </p>
          <ol className="space-y-3">
            {pattern.entries.map((entry, index) => (
              <li key={entry.id} className="space-y-3 rounded-lg border border-stone-200 p-3 dark:border-stone-700">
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
                    min={0.000001}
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
          {editor.preview.error && (
            <p role="status" className="text-sm text-red-700 dark:text-red-400">
              {t('editor.completePattern')}
            </p>
          )}
          {[
            ...new Map(
              warnings.map((warning) => [`${warning.kind}:${warning.actualCm}:${warning.recommendedCm}`, warning]),
            ).values(),
          ].map((warning, index) => (
            <p key={index} role="status" className="text-sm text-red-700 dark:text-red-400">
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
            </p>
          ))}
          <PlantClearanceFields
            area={projected}
            plan={editor.rows}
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
