import type { PatternRowArea } from '@/domain/layout/areaPlan';
import type { RowComponent, RowPattern } from '@/domain/layout/rowPattern';
import { removeRowComponent, reorderRowComponent } from '@/domain/layout/rowPatternEdits';
import type { BedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { fieldGroup } from '@/shared/ui/classNames';
import { NumberField } from '@/shared/ui/NumberField';
import { SMALLEST_POSITIVE_AMOUNT } from '@/shared/ui/numberInput';

import { CropCultivarFields } from './CropCultivarFields';

type MixedPattern = Exclude<RowPattern, { kind: 'single' }>;

type Props = {
  area: PatternRowArea;
  pattern: MixedPattern;
  entry: RowComponent;
  index: number;
  color: string | undefined;
  /** The plants of this entry, when the preview counts them. */
  plants: number | undefined;
  editor: BedEditor;
  onChange: (pattern: RowPattern, extra?: { rowSpacingCm?: number }) => void;
};

/** One entry of a mixed pattern: its crop, the gap between its plants and its place in the sequence. */
export function PatternEntryFields({ area, pattern, entry, index, color, plants, editor, onChange }: Props) {
  const { t } = useI18n();
  const { draft } = editor;
  const withEntry = (change: Partial<RowComponent>) =>
    pattern.entries.map((item) => (item.id === entry.id ? { ...item, ...change } : item));
  return (
    <li className={fieldGroup}>
      <p className="flex items-center gap-2 text-sm font-semibold">
        <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: color }} />
        {pattern.kind === 'in-row' ? t('editor.sequenceEntry') : t('editor.rowEntry')} {index + 1}
        {plants !== undefined ? ` · ${t('editor.plants', { count: plants })}` : ''}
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
            const entries = withEntry({ plant, plantSpacingCm: plant.plantSpacingCm ?? 0 });
            onChange({ ...pattern, entries }, { rowSpacingCm: entryRowSpacing(area, entries) });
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
          onChange={(event) =>
            onChange({ ...pattern, entries: withEntry({ plantSpacingCm: Number(event.target.value) }) })
          }
        />
        <Button
          variant="secondary"
          disabled={!entry.plant.plantSpacingCm}
          aria-label={t('editor.resetEntrySpacing', { number: index + 1 })}
          onClick={() => onChange({ ...pattern, entries: withEntry({ plantSpacingCm: entry.plant.plantSpacingCm! }) })}
        >
          {t('editor.reset')}
        </Button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Button
          variant="secondary"
          disabled={index === 0}
          aria-label={t('editor.moveEntryEarlier', { number: index + 1 })}
          onClick={() => onChange(reorderRowComponent(pattern, index, -1))}
        >
          {t('editor.earlier')}
        </Button>
        <Button
          variant="secondary"
          disabled={index === pattern.entries.length - 1}
          aria-label={t('editor.moveEntryLater', { number: index + 1 })}
          onClick={() => onChange(reorderRowComponent(pattern, index, 1))}
        >
          {t('editor.later')}
        </Button>
        <Button
          variant="danger"
          disabled={pattern.entries.length <= 2}
          aria-label={t('editor.removeEntry', { number: index + 1 })}
          onClick={() => onChange(removeRowComponent(area, index))}
        >
          {t('editor.remove')}
        </Button>
      </div>
    </li>
  );
}

// A row gap already set stays; otherwise the widest crop's gap, once every entry has a crop that names one.
function entryRowSpacing(area: PatternRowArea, entries: readonly RowComponent[]): number {
  if (area.rowSpacingCm > 0) return area.rowSpacingCm;
  if (!entries.every((item) => item.plant.id && item.plant.rowSpacingCm !== null)) return 0;
  return Math.max(...entries.map((item) => item.plant.rowSpacingCm!));
}
