import type { ReactNode } from 'react';

import { groupByCrop } from '@/domain/layout/cropGroups';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import type { PlantTotal } from '@/domain/layout/planPreview';
import { addSpent, spentText } from '@/domain/layout/spentPlants';
import type { SpentCount } from '@/domain/layout/spentPlants';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { dividedList, faintText } from '@/shared/ui/classNames';

import { CropDot } from './CropDot';

type Props = {
  totals: readonly PlantTotal[];
  /** Whether a crop held by several areas says how many: for the summary of one bed. */
  showAreas?: boolean;
};

type LineProps = { crop?: CropSnapshot; note?: string; count: string; strong?: boolean; children: ReactNode };

/** The plants of a bed or a garden by crop, each with its total and, under it, its cultivars in the colours of the drawing. */
export function PlantsByCrop({ totals, showAreas = false }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  // Beside a crop: the areas holding it, and its plants that stand dead or at the end of their cycle.
  const note = (total: PlantTotal) =>
    [showAreas && total.areas > 1 ? t('editor.inAreas', { count: total.areas }) : '', spentText(t, total)]
      .filter(Boolean)
      .join(' · ');
  return (
    <ul className={dividedList}>
      {groupByCrop(totals, display, locale).map(({ id, name, entries }) => {
        // A crop with no cultivar chosen is one line, with its own colour.
        const plain = entries.length === 1 && !entries[0].cultivar ? entries[0].item : undefined;
        const plants = entries.reduce((sum, { item }) => sum + item.plants, 0);
        const spent = entries.reduce<SpentCount>((sum, { item }) => addSpent(sum, item), {});
        return (
          <li key={id} className="space-y-1 py-2 first:pt-0 last:pb-0">
            <Line
              crop={plain?.crop}
              note={plain ? note(plain) : spentText(t, spent)}
              count={t('editor.plants', { count: plants })}
              strong
            >
              {name}
            </Line>
            {!plain && (
              <ul className="space-y-1">
                {entries.map(({ item, cultivar }) => (
                  <li key={item.id}>
                    <Line crop={item.crop} note={note(item)} count={item.plants.toLocaleString(locale)}>
                      {cultivar ?? t('editor.withoutCultivar')}
                    </Line>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

// The colour of a crop, where it has one, its name and its count.
function Line({ crop, note, count, strong, children }: LineProps) {
  const weight = strong ? 'font-semibold' : '';
  return (
    <div className="flex items-start gap-2">
      {crop && <CropDot crop={crop} />}
      <span className="min-w-0 flex-1 break-words">
        <span className={weight}>{children}</span>
        {note && <span className={`ml-2 ${faintText}`}>{note}</span>}
      </span>
      <span className={`shrink-0 tabular-nums ${weight}`}>{count}</span>
    </div>
  );
}
