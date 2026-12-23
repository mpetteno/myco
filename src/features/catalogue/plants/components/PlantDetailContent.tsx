import { useEffect, useRef, useState } from 'react';

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import { CatalogueLoadState } from '@/features/catalogue/components/CatalogueLoadState';
import { usePlantCatalogue } from '@/features/catalogue/plants/hooks/usePlantCatalogue';
import type { PlantDetailTarget, PlantDetailProps } from '@/features/catalogue/plants/types/plantDetail';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';

import { FamilyReading } from './FamilyReading';
import { KeyedCropEditor } from './KeyedCropEditor';
import { PlantDetailLinks } from './PlantDetailLinks';
import { PlantEntryForm } from './PlantEntryForm';

/** A family's page or a crop's, the form for an administrator and text for a reader, with links to the entries beside it in the list it was opened from. */
export function PlantDetailContent({ initial, siblings: initialSiblings, onBack }: PlantDetailProps) {
  const { t } = useI18n();
  const navigation = useWorkspaceNavigation();
  const [target, setTarget] = useState(initial);
  const [siblings, setSiblings] = useState(initialSiblings);
  // The catalogue every screen shares: a family saved here shows in the list behind.
  const { data: catalogue, isAdmin, error, reload } = usePlantCatalogue(() => {});
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bringIntoView(container.current);
    if (target.kind !== 'family') return;
    const heading = container.current?.querySelector<HTMLElement>('h3');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }, [target.kind, target.id]);

  function open(next: PlantDetailTarget, sequence: readonly PlantDetailTarget[]) {
    const action = () => {
      setTarget(next);
      setSiblings(sequence);
    };
    navigation.requestLeave(action);
  }
  const links = (catalogue: PlantCatalogue) => (
    <PlantDetailLinks catalogue={catalogue} target={target} siblings={siblings} onOpen={open} />
  );
  const key = `${target.kind}:${target.id}`;
  if (target.kind !== 'family')
    return (
      <div ref={container}>
        <KeyedCropEditor
          key={key}
          cropId={target.kind === 'cultivar' ? target.cropId : target.id}
          cultivarId={target.kind === 'cultivar' ? target.id : undefined}
          name={target.name}
          onBack={onBack}
          navigation={links}
          // A crop's editor focuses its own heading once it shows, then asks only to be brought into view.
          onReady={() => bringIntoView(container.current)}
        />
      </div>
    );
  // A family saved while the catalogue could not be read again opens as saved (useCatalogueForm).
  const family = catalogue?.families.find((item) => item.id === target.id);
  if (catalogue && family && !isAdmin)
    return (
      <div ref={container}>
        <FamilyReading family={family} onBack={onBack} navigation={links(catalogue)} />
      </div>
    );
  return (
    <div ref={container}>
      {catalogue && family ? (
        <PlantEntryForm
          key={key}
          kind="family"
          families={catalogue.families}
          current={family}
          onCancel={onBack}
          navigation={links(catalogue)}
        />
      ) : (
        <CatalogueLoadState
          loading="catalogue.loadingPlants"
          error={error || (catalogue ? t('catalogue.entryUnavailable') : '')}
          onRetry={catalogue ? undefined : reload}
          onBack={onBack}
        />
      )}
    </div>
  );
}

// Scrolls the page so that `element` starts at its top.
function bringIntoView(element: HTMLElement | null) {
  const scroller = element?.closest('[data-page-scroll]');
  if (element && scroller)
    scroller.scrollTop += element.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
}
