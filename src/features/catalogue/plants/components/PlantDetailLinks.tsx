import type { Catalogue } from '@/domain/catalogue/catalogue';
import { CatalogueSiblingNavigation } from '@/features/catalogue/components/CatalogueSiblingNavigation';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { PlantDetailTarget } from '@/features/catalogue/plants/types/plantDetail';
import {
  childTargets,
  cropTargets,
  familyTargets,
  targetTable,
} from '@/features/catalogue/plants/utils/plantDetailTargets';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';

type Props = {
  data: Catalogue;
  target: PlantDetailTarget;
  siblings: readonly PlantDetailTarget[];
  onOpen: (next: PlantDetailTarget, sequence: readonly PlantDetailTarget[], data: Catalogue) => void;
};

export function PlantDetailLinks({ data, target, siblings, onOpen }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const name = (entry: PlantDetailTarget) => display.name(targetTable[entry.kind], entry);
  const compare = (a: PlantDetailTarget, b: PlantDetailTarget) => name(a).localeCompare(name(b), locale);
  const crop = data.plants.find((item) => item.id === (target.kind === 'cultivar' ? target.cropId : target.id));
  const family = data.families.find((item) => item.id === (target.kind === 'family' ? target.id : crop?.familyId));
  const index = siblings.findIndex((item) => item.kind === target.kind && item.id === target.id);
  const previous = index > 0 ? siblings[index - 1] : undefined;
  const next = index >= 0 ? siblings[index + 1] : undefined;
  const children = childTargets(data, target).sort(compare);
  return (
    <div className="space-y-3">
      <CatalogueSiblingNavigation
        onPrevious={previous ? () => onOpen(previous, siblings, data) : undefined}
        onNext={next ? () => onOpen(next, siblings, data) : undefined}
      />
      <nav aria-label={t('catalogue.relatedEntries')} className="space-y-2">
        {target.kind !== 'family' && family && (
          <Button
            type="button"
            variant="secondary"
            aria-label={t('catalogue.openFamily', { name: display.name('plant_families', family) })}
            onClick={() =>
              onOpen({ kind: 'family', id: family.id, name: family.name }, familyTargets(data).sort(compare), data)
            }
          >
            {t('catalogue.parentFamily', { name: display.name('plant_families', family) })}
          </Button>
        )}
        {target.kind === 'cultivar' && crop && (
          <Button
            type="button"
            variant="secondary"
            aria-label={t('catalogue.openCrop', { name: display.name('plant_types', crop) })}
            onClick={() =>
              onOpen(
                { kind: 'crop', id: crop.id, name: crop.name },
                cropTargets(data, crop.familyId).sort(compare),
                data,
              )
            }
          >
            {t('catalogue.parentCrop', { name: display.name('plant_types', crop) })}
          </Button>
        )}
        {target.kind !== 'cultivar' && (
          <details>
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">
              {t(target.kind === 'family' ? 'catalogue.relatedCrops' : 'catalogue.relatedCultivars', {
                count: children.length,
              })}
            </summary>
            {children.length ? (
              <ul className="space-y-2">
                {children.map((child) => (
                  <li key={child.id}>
                    <Button
                      type="button"
                      variant="secondary"
                      aria-label={t(child.kind === 'crop' ? 'catalogue.openCrop' : 'catalogue.openCultivar', {
                        name: name(child),
                      })}
                      onClick={() => onOpen(child, children, data)}
                    >
                      {name(child)}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <Hint size="sm">
                {t(target.kind === 'family' ? 'catalogue.noRelatedCrops' : 'catalogue.noRelatedCultivars')}
              </Hint>
            )}
          </details>
        )}
      </nav>
    </div>
  );
}
