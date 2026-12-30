import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import { CatalogueLoadState } from '@/features/catalogue/components/CatalogueLoadState';
import { useCatalogueBrowsing } from '@/features/catalogue/hooks/catalogueBrowsingContext';
import { useListLabel } from '@/features/catalogue/hooks/useListLabel';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { usePlantCatalogue } from '@/features/catalogue/plants/hooks/usePlantCatalogue';
import type { PlantDetailTarget, PlantPage } from '@/features/catalogue/plants/types/plantDetail';
import { detailKindTable } from '@/features/catalogue/plants/utils/plantDetailTargets';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { PageBackLabel } from '@/shared/navigation/PageBackLabel';
import { scrollPanelTop } from '@/shared/ui/scrollPanelTop';

import { FamilyReading } from './FamilyReading';
import { KeyedCropEditor } from './KeyedCropEditor';
import { PlantDetailLinks } from './PlantDetailLinks';
import { PlantEntryForm } from './PlantEntryForm';

/**
 * The page of the catalogue's trail: a family's or a crop's, the form for an administrator and
 * text for a reader, with links to the entries beside it in its sequence and to the ones it
 * belongs to. Back is named for the page or the list it returns to.
 */
export function PlantDetailContent({ page: { target, siblings } }: { page: PlantPage }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const listLabel = useListLabel();
  const { trail, follow, step, back, showList } = useCatalogueBrowsing();
  // The catalogue every screen shares: a family saved here shows in the list behind.
  const { data: catalogue, isAdmin, error, reload } = usePlantCatalogue(() => {});
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // From the page's top, so the sections and the entry's Back are in view above it.
    scrollPanelTop(container.current);
    if (target.kind !== 'family') return;
    const heading = container.current?.querySelector<HTMLElement>('h3');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }, [target.kind, target.id]);

  const nameOf = (entry: PlantDetailTarget) => display.name(detailKindTable[entry.kind], entry);
  // The crop a cultivar is of, which goes before its name.
  const cropOf = (entry: PlantDetailTarget) => {
    const crop = entry.kind === 'cultivar' && catalogue?.crops.find((item) => item.id === entry.cropId);
    return crop ? display.name('crops', crop) : '';
  };
  const before = trail?.earlier.at(-1)?.target;
  const backLabel = before
    ? t('catalogue.backTo', { name: [cropOf(before), nameOf(before)].filter(Boolean).join(' · ') })
    : trail && listLabel(trail.origin);
  const links = (catalogue: PlantCatalogue) => (
    <PlantDetailLinks
      catalogue={catalogue}
      target={target}
      siblings={siblings}
      onStep={step}
      onFollow={(next, sequence) => follow({ target: next, siblings: sequence })}
      onList={(section) => showList(section, { search: '', parentId: target.id })}
    />
  );
  // Every state of the page is under the same Back.
  const framed = (content: ReactNode) => (
    <PageBackLabel label={backLabel || t('catalogue.cancel')}>
      <div ref={container}>{content}</div>
    </PageBackLabel>
  );
  const key = `${target.kind}:${target.id}`;
  if (target.kind !== 'family')
    return framed(
      <KeyedCropEditor
        key={key}
        cropId={target.kind === 'cultivar' ? target.cropId : target.id}
        cultivarId={target.kind === 'cultivar' ? target.id : undefined}
        name={target.name}
        onBack={back}
        navigation={links}
        // A crop's editor focuses its own heading once it shows, then asks only for the page's top.
        onReady={() => scrollPanelTop(container.current)}
      />,
    );
  // A family saved while the catalogue could not be read again opens as saved (useCatalogueForm).
  const family = catalogue?.families.find((item) => item.id === target.id);
  if (catalogue && family && !isAdmin)
    return framed(<FamilyReading family={family} onBack={back} navigation={links(catalogue)} />);
  if (catalogue && family)
    return framed(
      <PlantEntryForm
        key={key}
        kind="family"
        families={catalogue.families}
        current={family}
        onCancel={back}
        navigation={links(catalogue)}
      />,
    );
  return framed(
    <CatalogueLoadState
      loading="catalogue.loadingPlants"
      error={error || (catalogue ? t('catalogue.entryUnavailable') : '')}
      onRetry={catalogue ? undefined : reload}
      onBack={back}
    />,
  );
}
