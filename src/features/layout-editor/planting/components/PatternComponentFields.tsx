import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { PatternRowArea } from '@/domain/layout/areaPlan';
import { widestRowSpacingCm } from '@/domain/layout/rowPattern';
import type { MixedPattern, RowComponent, RowPattern } from '@/domain/layout/rowPattern';
import { removeRowComponent, reorderRowComponent } from '@/domain/layout/rowPatternEdits';
import { CropCultivarFields } from '@/features/catalogue/plants/components/CropCultivarFields';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { fieldGroup } from '@/shared/ui/classNames';
import { NumberField } from '@/shared/ui/NumberField';
import { SMALLEST_POSITIVE_AMOUNT } from '@/shared/ui/numberInput';

type Props = {
  area: PatternRowArea;
  pattern: MixedPattern;
  component: RowComponent;
  index: number;
  color: string | undefined;
  /** The plants of this entry, when the preview counts them. */
  plants: number | undefined;
  catalogue: PlantCatalogue;
  onChange: (pattern: RowPattern, extra?: { rowSpacingCm?: number }) => void;
};

/** One entry of a mixed pattern: its crop, the gap between its plants and its place in the sequence. */
export function PatternComponentFields({ area, pattern, component, index, color, plants, catalogue, onChange }: Props) {
  const { t } = useI18n();
  const withEntry = (change: Partial<RowComponent>) =>
    pattern.components.map((item) => (item.id === component.id ? { ...item, ...change } : item));
  return (
    <li className={fieldGroup}>
      <p className="flex items-center gap-2 text-sm font-semibold">
        <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: color }} />
        {pattern.kind === 'in-row' ? t('editor.sequenceEntry') : t('editor.rowEntry')} {index + 1}
        {plants !== undefined ? ` · ${t('editor.plants', { count: plants })}` : ''}
      </p>
      <CropCultivarFields
        searchable
        catalogue={catalogue}
        idPrefix={`pattern-${component.id}`}
        crop={component.crop.id ? component.crop : undefined}
        onCrop={(crop) => {
          const components = withEntry({ crop, plantSpacingCm: crop.plantSpacingCm ?? 0 });
          // A row gap already set stays; otherwise the widest crop's, once every entry has a crop that names one.
          const rowSpacingCm =
            area.rowSpacingCm > 0 ? area.rowSpacingCm : widestRowSpacingCm({ ...pattern, components });
          onChange({ ...pattern, components }, { rowSpacingCm });
        }}
      />
      <div className="flex items-end gap-2">
        <NumberField
          id={`pattern-spacing-${component.id}`}
          label={t('editor.betweenPlants')}
          required
          min={SMALLEST_POSITIVE_AMOUNT}
          step="any"
          value={component.plantSpacingCm || ''}
          onChange={(event) =>
            onChange({ ...pattern, components: withEntry({ plantSpacingCm: Number(event.target.value) }) })
          }
        />
        <Button
          variant="secondary"
          disabled={!component.crop.plantSpacingCm}
          aria-label={t('editor.resetEntrySpacing', { number: index + 1 })}
          onClick={() => {
            const spacing = component.crop.plantSpacingCm;
            if (spacing) onChange({ ...pattern, components: withEntry({ plantSpacingCm: spacing }) });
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
          onClick={() => onChange(reorderRowComponent(pattern, index, -1))}
        >
          {t('editor.earlier')}
        </Button>
        <Button
          variant="secondary"
          disabled={index === pattern.components.length - 1}
          aria-label={t('editor.moveEntryLater', { number: index + 1 })}
          onClick={() => onChange(reorderRowComponent(pattern, index, 1))}
        >
          {t('editor.later')}
        </Button>
        <Button
          variant="danger"
          disabled={pattern.components.length <= 2}
          aria-label={t('editor.removeEntry', { number: index + 1 })}
          onClick={() => onChange(removeRowComponent(area, index))}
        >
          {t('editor.remove')}
        </Button>
      </div>
    </li>
  );
}
