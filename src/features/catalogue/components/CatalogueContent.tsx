import { useState, useRef, useEffect } from 'react';

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { MulchCataloguePanel } from '@/features/catalogue/mulch-materials/components/MulchCataloguePanel';
import { PlantCataloguePanel } from '@/features/catalogue/plants/components/PlantCataloguePanel';
import { GroundCataloguePanel } from '@/features/catalogue/products/components/GroundCataloguePanel';
import { loadReferenceData } from '@/features/catalogue/reference/api/referenceRepository';
import { ReferenceCataloguePanel } from '@/features/catalogue/reference/components/ReferenceCataloguePanel';
import { SeedMixturePanel } from '@/features/catalogue/seed-mixtures/components/SeedMixturePanel';
import { CatalogueTransferPanel } from '@/features/catalogue/transfer/components/CatalogueTransferPanel';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { usePageBackRegistry } from '@/shared/navigation/pageBackContext';
import { PageBackScope } from '@/shared/navigation/PageBackScope';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { Button } from '@/shared/ui/Button';
import { EditorScreen } from '@/shared/ui/EditorScreen';
import { FieldScope } from '@/shared/ui/FieldScope';
import { Hint } from '@/shared/ui/Hint';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Select } from '@/shared/ui/Select';

const groups = [
  {
    label: 'catalogue.plants',
    sections: [
      { id: 'families', label: 'catalogue.families' },
      { id: 'plants', label: 'catalogue.crops' },
      { id: 'plant_cultivars', label: 'catalogue.label.cultivars' },
      { id: 'seed_mixtures', label: 'catalogue.seedMixtures' },
    ],
  },
  {
    label: 'catalogue.mulch',
    sections: [
      { id: 'materials', label: 'catalogue.materials' },
      { id: 'mulch_categories', label: 'catalogue.label.mulch_categories', admin: true },
    ],
  },
  {
    label: 'ground.products',
    sections: [
      { id: 'products', label: 'ground.products' },
      { id: 'product_categories', label: 'ground.categories', admin: true },
    ],
  },
  { label: 'catalogueTransfer.group', admin: true, sections: [{ id: 'transfer', label: 'catalogueTransfer.section' }] },
] as const;

type Section = (typeof groups)[number]['sections'][number]['id'];

export type CatalogueContentProps = { userId: string; onBack: () => void; backLabel?: string; garden?: GardenDocument };

export function CatalogueContent({ userId, onBack, backLabel }: CatalogueContentProps) {
  const { t } = useI18n();
  const phone = usePhoneLayout();
  const navigation = useWorkspaceNavigation()!;
  const [section, setSection] = useState<Section>('families');
  const [visited, setVisited] = useState<readonly Section[]>(['families']);
  const [admin, setAdmin] = useState(false);
  const { back: detailBack, register: registerBack } = usePageBackRegistry();
  const scroller = useRef<HTMLDivElement>(null);
  const positions = useRef<Partial<Record<Section, number>>>({});
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    let alive = true;
    void loadReferenceData(userId)
      .then((data) => {
        if (alive) setAdmin(data.isAdmin);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [userId]);
  const shown = groups.filter((item) => !('admin' in item) || admin);
  const group = groups.find((item) => item.sections.some((item) => item.id === section))!;
  const label = groups.flatMap((item) => [...item.sections]).find((item) => item.id === section)!.label;
  function choose(next: Section) {
    if (next === section) return;
    navigation.request(() => {
      positions.current[section] = scroller.current?.scrollTop ?? 0;
      setVisited((current) => (current.includes(next) ? current : [...current, next]));
      setSection(next);
      requestAnimationFrame(() => {
        if (scroller.current) scroller.current.scrollTop = positions.current[next] ?? 0;
        heading.current?.focus({ preventScroll: true });
      });
    });
  }
  return (
    <EditorScreen
      toolbar={null}
      header={
        <PageHeader
          title={t('catalogue.title')}
          subtitle={t(label)}
          back={
            detailBack ?? {
              label: backLabel ?? t('catalogue.backToGardens'),
              onClick: () => navigation.request(onBack),
            }
          }
          actions={
            <>
              <ThemeToggle />
              <WorkspaceNav />
            </>
          }
        />
      }
    >
      <div ref={scroller} data-page-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div
          className={
            phone
              ? 'phone-content space-y-6'
              : 'mx-auto max-w-4xl space-y-5 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6'
          }
        >
          {phone && !detailBack && (
            <Select
              className="w-full"
              aria-label={t('translation.sections')}
              value={section}
              onChange={(event) => choose(event.target.value as Section)}
            >
              {shown.map((item) => (
                <optgroup key={item.label} label={t(item.label)}>
                  {item.sections
                    .filter((entry) => !('admin' in entry) || admin)
                    .map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {t(entry.label)}
                      </option>
                    ))}
                </optgroup>
              ))}
            </Select>
          )}
          {!phone && (
            <>
              <Hint size="sm">{t('catalogue.description')}</Hint>
              <nav
                aria-label={t('translation.groups')}
                className={`grid gap-2 ${shown.length > 3 ? 'grid-cols-4' : 'grid-cols-3'}`}
              >
                {shown.map((item) => (
                  <Button
                    key={item.label}
                    variant={item === group ? 'primary' : 'secondary'}
                    aria-current={item === group ? 'page' : undefined}
                    onClick={() => choose(item.sections[0].id)}
                  >
                    {t(item.label)}
                  </Button>
                ))}
              </nav>
              <nav aria-label={t('translation.sections')} className="flex flex-wrap gap-2">
                {group.sections
                  .filter((item) => !('admin' in item) || admin)
                  .map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={item.id === section ? 'page' : undefined}
                      className={`min-h-11 cursor-pointer rounded-lg px-3 text-sm focus-visible:outline-2 focus-visible:outline-green-600 ${item.id === section ? 'bg-stone-200 font-semibold dark:bg-stone-800' : 'underline underline-offset-4'}`}
                      onClick={() => choose(item.id)}
                    >
                      {'admin' in item
                        ? t('translation.configure', { name: t(item.label).toLocaleLowerCase() })
                        : t(item.label)}
                    </button>
                  ))}
              </nav>
            </>
          )}
          <h2
            ref={heading}
            tabIndex={-1}
            id="catalogue-heading"
            className={phone ? 'sr-only focus:outline-none' : 'text-lg font-semibold focus:outline-none'}
          >
            {t(label)}
          </h2>
          {visited.map((item) => (
            <FieldScope key={item} prefix={item !== section ? `hidden-${item}-` : ''}>
              <PageBackScope enabled={item === section} register={registerBack}>
                <section
                  hidden={item !== section}
                  inert={item !== section}
                  aria-label={t(
                    groups.flatMap((group) => [...group.sections]).find((entry) => entry.id === item)!.label,
                  )}
                >
                  {item === 'families' || item === 'plants' ? (
                    <PlantCataloguePanel userId={userId} section={item} />
                  ) : item === 'seed_mixtures' ? (
                    <SeedMixturePanel userId={userId} />
                  ) : item === 'materials' ? (
                    <MulchCataloguePanel userId={userId} />
                  ) : item === 'products' || item === 'product_categories' ? (
                    <GroundCataloguePanel userId={userId} section={item} />
                  ) : item === 'transfer' ? (
                    <CatalogueTransferPanel onImported={() => setVisited(['transfer'])} />
                  ) : (
                    <ReferenceCataloguePanel userId={userId} section={item} />
                  )}
                </section>
              </PageBackScope>
            </FieldScope>
          ))}
        </div>
      </div>
    </EditorScreen>
  );
}
