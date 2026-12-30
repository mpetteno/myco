import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { PatternRowArea } from '@/domain/layout/areaPlan';
import { cropLetter } from '@/domain/layout/cropLetter';
import { withFormat } from '@/domain/layout/cropSnapshot';
import { widestRowSpacingCm } from '@/domain/layout/rowPattern';
import type { MixedPattern, RowComponent, RowPattern } from '@/domain/layout/rowPattern';
import { reorderRowComponent } from '@/domain/layout/rowPatternEdits';
import { CropPickerField } from '@/features/catalogue/plants/components/CropPickerField';
import { useFieldReasons } from '@/features/layout-editor/area/hooks/useFieldReasons';
import { changeListItem, itemAfterRemoval } from '@/features/layout-editor/area/utils/listItemFocus';
import type { ItemMove } from '@/features/layout-editor/area/utils/listItemFocus';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { fieldGroup } from '@/shared/ui/classNames';
import { useScopedId } from '@/shared/ui/FieldScope';
import { LiveNumberField } from '@/shared/ui/LiveNumberField';
import { SMALLEST_POSITIVE_AMOUNT } from '@/shared/ui/numberInput';

import { ActualPlantGap } from './ActualPlantGap';
import { CropMethodField } from './CropMethodField';

type Props = {
  area: PatternRowArea;
  pattern: MixedPattern;
  component: RowComponent;
  color: string | undefined;
  /** The plants of this entry, when the preview counts them. */
  plants: number | undefined;
  catalogue: PlantCatalogue;
  onChange: (pattern: RowPattern, extra?: { rowSpacingCm?: number }) => void;
  onRemove: () => void;
};

/** One entry of a mixed pattern: its crop, the gap between its plants and its place in the sequence. */
export function PatternComponentFields({
  area,
  pattern,
  component,
  color,
  plants,
  catalogue,
  onChange,
  onRemove,
}: Props) {
  const { t } = useI18n();
  const error = useFieldReasons(area);
  const gapId = useScopedId(`pattern-gap-${component.id}`);
  const index = pattern.components.indexOf(component);
  const letter = cropLetter(index);
  const withEntry = (change: Partial<RowComponent>) =>
    pattern.components.map((item) => (item.id === component.id ? { ...item, ...change } : item));
  const move = (pressed: HTMLElement, action: ItemMove) =>
    changeListItem(pressed, () => onChange(reorderRowComponent(pattern, index, action === 'earlier' ? -1 : 1)), {
      item: component.id,
      action,
    });
  return (
    <li data-list-item={component.id} className={fieldGroup}>
      <p className="flex items-center gap-2 text-sm font-semibold">
        <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: color }} />
        {t('editor.patternCrop', { letter })}
        {plants !== undefined ? ` · ${t('editor.plants', { count: plants })}` : ''}
      </p>
      <CropPickerField
        catalogue={catalogue}
        idPrefix={`pattern-${component.id}`}
        crop={component.crop.id ? component.crop : undefined}
        error={error('crop', component.id)}
        onCrop={(crop) => {
          const components = withEntry({ crop, plantSpacingCm: crop.plantSpacingCm ?? 0 });
          // A row gap already set stays; otherwise the widest crop's, once every entry has a crop that names one.
          const rowSpacingCm =
            area.rowSpacingCm > 0 ? area.rowSpacingCm : widestRowSpacingCm({ ...pattern, components });
          onChange({ ...pattern, components }, { rowSpacingCm });
        }}
        onFormat={(format) =>
          onChange({ ...pattern, components: withEntry({ crop: withFormat(component.crop, format) }) })
        }
      />
      <CropMethodField id={`pattern-method-${component.id}`} area={area} crop={component.crop} />
      <LiveNumberField
        id={`pattern-spacing-${component.id}`}
        label={t('editor.betweenPlants')}
        required
        min={SMALLEST_POSITIVE_AMOUNT}
        step="any"
        value={component.plantSpacingCm || ''}
        aria-describedby={gapId}
        error={error('plantSpacing', component.id)}
        onChange={(event) =>
          onChange({ ...pattern, components: withEntry({ plantSpacingCm: Number(event.target.value) }) })
        }
        after={
          <Button
            variant="secondary"
            width="auto"
            disabled={!component.crop.plantSpacingCm}
            aria-label={t('editor.resetEntrySpacing', { letter })}
            onClick={() => {
              const spacing = component.crop.plantSpacingCm;
              if (spacing) onChange({ ...pattern, components: withEntry({ plantSpacingCm: spacing }) });
            }}
          >
            {t('editor.reset')}
          </Button>
        }
      />
      <ActualPlantGap id={gapId} area={area} componentId={component.id} chosenCm={component.plantSpacingCm} />
      <div className="grid grid-cols-3 gap-2">
        <Button
          variant="secondary"
          disabled={index === 0}
          aria-label={t('editor.moveEntryEarlier', { letter })}
          data-item-action="earlier"
          onClick={(event) => move(event.currentTarget, 'earlier')}
        >
          {t('editor.earlier')}
        </Button>
        <Button
          variant="secondary"
          disabled={index === pattern.components.length - 1}
          aria-label={t('editor.moveEntryLater', { letter })}
          data-item-action="later"
          onClick={(event) => move(event.currentTarget, 'later')}
        >
          {t('editor.later')}
        </Button>
        <Button
          variant="danger"
          disabled={pattern.components.length <= 2}
          aria-label={t('editor.removeEntry', { letter })}
          data-item-action="remove"
          onClick={(event) =>
            changeListItem(event.currentTarget, onRemove, {
              item: itemAfterRemoval(pattern.components, index),
              action: 'remove',
            })
          }
        >
          {t('editor.remove')}
        </Button>
      </div>
    </li>
  );
}
