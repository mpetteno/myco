import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import { CatalogueSiblingNavigation } from '@/features/catalogue/components/CatalogueSiblingNavigation';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { PlantDetailTarget } from '@/features/catalogue/plants/types/plantDetail';
import {
  childTargets,
  cropTargets,
  familyTargets,
  detailKindTable,
} from '@/features/catalogue/plants/utils/plantDetailTargets';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Disclosure } from '@/shared/ui/Disclosure';
import { Hint } from '@/shared/ui/Hint';

type Props = {
  catalogue: PlantCatalogue;
  target: PlantDetailTarget;
  siblings: readonly PlantDetailTarget[];
  /** Shows another entry of the sequence in the place of this one. */
  onStep: (next: PlantDetailTarget) => void;
  /** Opens an entry this one belongs to or holds, with the entries beside it; Back returns here. */
  onFollow: (next: PlantDetailTarget, sequence: readonly PlantDetailTarget[]) => void;
  /** Shows the list of crops or of cultivars, narrowed to the ones of this entry. */
  onList: (section: 'plants' | 'plant_cultivars') => void;
};

export function PlantDetailLinks({ catalogue, target, siblings, onStep, onFollow, onList }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const name = (entry: PlantDetailTarget) => display.name(detailKindTable[entry.kind], entry);
  const compare = (a: PlantDetailTarget, b: PlantDetailTarget) => name(a).localeCompare(name(b), locale);
  const crop = catalogue.crops.find((item) => item.id === (target.kind === 'cultivar' ? target.cropId : target.id));
  const family = catalogue.families.find((item) => item.id === (target.kind === 'family' ? target.id : crop?.familyId));
  const index = siblings.findIndex((item) => item.kind === target.kind && item.id === target.id);
  const previous = index > 0 ? siblings[index - 1] : undefined;
  const next = index >= 0 ? siblings[index + 1] : undefined;
  const children = childTargets(catalogue, target).sort(compare);
  return (
    <div className="space-y-3">
      <CatalogueSiblingNavigation
        onPrevious={previous ? () => onStep(previous) : undefined}
        onNext={next ? () => onStep(next) : undefined}
      />
      <nav aria-label={t('catalogue.relatedEntries')} className="space-y-2">
        {target.kind !== 'family' && family && (
          <Button
            type="button"
            variant="secondary"
            aria-label={t('catalogue.openFamily', { name: display.name('plant_families', family) })}
            onClick={() =>
              onFollow({ kind: 'family', id: family.id, name: family.name }, familyTargets(catalogue).sort(compare))
            }
          >
            {t('catalogue.parentFamily', { name: display.name('plant_families', family) })}
          </Button>
        )}
        {target.kind === 'cultivar' && crop && (
          <Button
            type="button"
            variant="secondary"
            aria-label={t('catalogue.openCrop', { name: display.name('crops', crop) })}
            onClick={() =>
              onFollow(
                { kind: 'crop', id: crop.id, name: crop.name },
                cropTargets(catalogue, crop.familyId).sort(compare),
              )
            }
          >
            {t('catalogue.parentCrop', { name: display.name('crops', crop) })}
          </Button>
        )}
        {target.kind !== 'cultivar' && (
          <Disclosure
            inline
            title={t(target.kind === 'family' ? 'catalogue.relatedCrops' : 'catalogue.relatedCultivars', {
              count: children.length,
            })}
          >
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
                      onClick={() => onFollow(child, children)}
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
          </Disclosure>
        )}
        {target.kind !== 'cultivar' && children.length > 0 && (
          <Button
            type="button"
            variant="link"
            onClick={() => onList(target.kind === 'family' ? 'plants' : 'plant_cultivars')}
          >
            {t(target.kind === 'family' ? 'catalogue.showInCrops' : 'catalogue.showInCultivars')}
          </Button>
        )}
      </nav>
    </div>
  );
}
