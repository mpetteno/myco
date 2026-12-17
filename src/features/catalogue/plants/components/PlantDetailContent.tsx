import { useCallback, useEffect, useRef, useState } from 'react';

import type { Catalogue, PlantFamily } from '@/domain/catalogue/catalogue';
import { saveFamily } from '@/features/catalogue/api/catalogueRepository';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { useCatalogueSaved } from '@/features/catalogue/hooks/useCatalogueSaved';
import { usePlantCatalogue } from '@/features/catalogue/plants/hooks/usePlantCatalogue';
import type { PlantDetailTarget, PlantDetailProps } from '@/features/catalogue/plants/types/plantDetail';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';

import { CropGuidancePanel } from './CropGuidancePanel';
import { PlantDetailLinks } from './PlantDetailLinks';
import { PlantEntryForm } from './PlantEntryForm';

export function PlantDetailContent({ initial, siblings: initialSiblings, onBack }: PlantDetailProps) {
  const { t } = useI18n();
  const navigation = useWorkspaceNavigation();
  const [target, setTarget] = useState(initial);
  const [siblings, setSiblings] = useState(initialSiblings);
  // The catalogue every screen shares: a family saved here shows in the list behind.
  const { data: catalogue, error, reload } = usePlantCatalogue(() => {});
  const catalogueSaved = useCatalogueSaved();
  // The family as this page last saved it: the form keeps it when the catalogue cannot be read again.
  const [saved, setSaved] = useState<PlantFamily>();
  const container = useRef<HTMLDivElement>(null);
  const reveal = useCallback(() => {
    const element = container.current;
    const scroller = element?.closest('[data-page-scroll]');
    if (element && scroller)
      scroller.scrollTop += element.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    const heading = element?.querySelector<HTMLElement>('h3');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }, []);
  useEffect(reveal, [target.kind, target.id, reveal]);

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
          onReady={reveal}
        />
      </div>
    );
  const stored = catalogue?.families.find((item) => item.id === target.id);
  const family = saved?.id === target.id && (!stored || saved.version > stored.version) ? saved : stored;
  return (
    <div ref={container}>
      {catalogue && family ? (
        <PlantEntryForm
          key={key}
          kind="family"
          families={catalogue.families}
          current={family}
          readOnly={!catalogue.isAdmin}
          onCancel={onBack}
          navigation={links(catalogue)}
          onSave={async (details) => {
            setSaved(await saveFamily(details, family));
            await catalogueSaved();
          }}
        />
      ) : (
        <div className="space-y-3">
          <CatalogueBack onBack={onBack} />
          <p role={error || catalogue ? 'alert' : 'status'}>
            {error || (catalogue ? t('catalogue.entryUnavailable') : t('catalogue.loadingReference'))}
          </p>
          {error && (
            <Button variant="secondary" onClick={reload}>
              {t('catalogue.refresh')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
