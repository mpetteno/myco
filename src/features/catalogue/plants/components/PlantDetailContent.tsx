import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';

import type { Catalogue } from '@/domain/catalogue/catalogue';
import { catalogueErrorMessage } from '@/features/catalogue/api/catalogueErrors';
import { loadCatalogue, saveFamily } from '@/features/catalogue/api/catalogueRepository';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import type { PlantDetailTarget, PlantDetailProps } from '@/features/catalogue/plants/types/plantDetail';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';

import { CropGuidancePanel } from './CropGuidancePanel';
import { PlantDetailLinks } from './PlantDetailLinks';
import { PlantEntryForm } from './PlantEntryForm';

export function PlantDetailContent({
  userId,
  initial,
  siblings: initialSiblings,
  catalogue: initialCatalogue,
  onBack,
  onEditingChange,
}: PlantDetailProps) {
  const { t } = useI18n();
  const navigation = useWorkspaceNavigation();
  const [target, setTarget] = useState(initial);
  const [siblings, setSiblings] = useState(initialSiblings);
  const [catalogue, setCatalogue] = useState(initialCatalogue);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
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
  // The language at the time of failure words the message; a language change does not reload.
  const failed = useEffectEvent((problem: unknown) => setError(catalogueErrorMessage(problem, t)));
  useEffect(() => {
    if (target.kind !== 'family' || catalogue) return;
    let alive = true;
    void loadCatalogue(userId)
      .then((data) => {
        if (alive) setCatalogue(data);
      })
      .catch((problem) => {
        if (alive) failed(problem);
      });
    return () => {
      alive = false;
    };
  }, [target.kind, catalogue, userId, attempt]);
  useEffect(reveal, [target.kind, target.id, reveal]);

  function open(next: PlantDetailTarget, sequence: readonly PlantDetailTarget[], data: Catalogue) {
    const action = () => {
      setTarget(next);
      setSiblings(sequence);
      // A Save-and-leave action was created before the save finished. Retain its newer family revisions.
      setCatalogue((current) => ({
        ...data,
        families: data.families.map((family) => {
          const saved = current?.families.find((item) => item.id === family.id);
          return saved && saved.version > family.version ? saved : family;
        }),
      }));
      setError('');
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
          userId={userId}
          cropId={target.kind === 'cultivar' ? target.cropId : target.id}
          cultivarId={target.kind === 'cultivar' ? target.id : undefined}
          name={target.name}
          onBack={onBack}
          onEditingChange={onEditingChange}
          navigation={links}
          onReady={reveal}
        />
      </div>
    );
  const family = catalogue?.families.find((item) => item.id === target.id);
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
            const saved = await saveFamily(details, family);
            setCatalogue(
              (current) =>
                current && {
                  ...current,
                  families: current.families.map((item) => (item.id === saved.id ? saved : item)),
                },
            );
          }}
        />
      ) : (
        <div className="space-y-3">
          <CatalogueBack onBack={onBack} />
          <p role={error || catalogue ? 'alert' : 'status'}>
            {error || (catalogue ? t('catalogue.entryUnavailable') : t('catalogue.loadingReference'))}
          </p>
          {error && (
            <Button
              variant="secondary"
              onClick={() => {
                setError('');
                setAttempt((value) => value + 1);
              }}
            >
              {t('catalogue.refresh')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
