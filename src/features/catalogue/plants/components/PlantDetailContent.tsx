import { useCallback, useEffect, useRef, useState } from 'react';

import type { Catalogue } from '@/domain/catalogue/catalogue';
import { CatalogueLoadState } from '@/features/catalogue/components/CatalogueLoadState';
import { usePlantCatalogue } from '@/features/catalogue/plants/hooks/usePlantCatalogue';
import type { PlantDetailTarget, PlantDetailProps } from '@/features/catalogue/plants/types/plantDetail';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';

import { CropGuidancePanel } from './CropGuidancePanel';
import { PlantDetailLinks } from './PlantDetailLinks';
import { PlantEntryForm } from './PlantEntryForm';

/** A family's form or a crop's editor, with links to the entries beside it in the list it was opened from. */
export function PlantDetailContent({ initial, siblings: initialSiblings, onBack }: PlantDetailProps) {
  const { t } = useI18n();
  const navigation = useWorkspaceNavigation();
  const [target, setTarget] = useState(initial);
  const [siblings, setSiblings] = useState(initialSiblings);
  // The catalogue every screen shares: a family saved here shows in the list behind.
  const { data: catalogue, isAdmin, error, reload } = usePlantCatalogue(() => {});
  const container = useRef<HTMLDivElement>(null);
  // A crop's editor focuses its own heading once it shows, then asks only to be brought into view.
  const bringIntoView = useCallback(() => {
    const element = container.current;
    const scroller = element?.closest('[data-page-scroll]');
    if (element && scroller)
      scroller.scrollTop += element.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  }, []);
  useEffect(() => {
    bringIntoView();
    if (target.kind !== 'family') return;
    const heading = container.current?.querySelector<HTMLElement>('h3');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }, [target.kind, target.id, bringIntoView]);

  function open(next: PlantDetailTarget, sequence: readonly PlantDetailTarget[]) {
    const action = () => {
      setTarget(next);
      setSiblings(sequence);
    };
    if (navigation) navigation.request(action);
    else action();
  }
  const links = (data: Catalogue) => <PlantDetailLinks data={data} target={target} siblings={siblings} onOpen={open} />;
  const key = `${target.kind}:${target.id}`;
  if (target.kind !== 'family')
    return (
      <div ref={container}>
        <CropGuidancePanel
          key={key}
          cropId={target.kind === 'cultivar' ? target.cropId : target.id}
          cultivarId={target.kind === 'cultivar' ? target.id : undefined}
          name={target.name}
          onBack={onBack}
          navigation={links}
          onReady={bringIntoView}
        />
      </div>
    );
  // A family saved while the catalogue could not be read again opens as saved (useCatalogueForm).
  const family = catalogue?.families.find((item) => item.id === target.id);
  return (
    <div ref={container}>
      {catalogue && family ? (
        <PlantEntryForm
          key={key}
          kind="family"
          families={catalogue.families}
          current={family}
          readOnly={!isAdmin}
          onCancel={onBack}
          navigation={links(catalogue)}
        />
      ) : (
        <CatalogueLoadState
          loading="translation.loadingPlants"
          error={error || (catalogue ? t('catalogue.entryUnavailable') : '')}
          onRetry={catalogue ? undefined : reload}
          onBack={onBack}
        />
      )}
    </div>
  );
}
