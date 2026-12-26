import { use } from 'react';

import { CatalogueBrowsingContext } from '@/features/catalogue/hooks/catalogueBrowsingContext';
import { useCatalogueAdmin } from '@/features/catalogue/hooks/useCatalogueAdmin';
import { useCatalogueSections } from '@/features/catalogue/hooks/useCatalogueSections';
import { useListLabel } from '@/features/catalogue/hooks/useListLabel';
import { MulchCataloguePanel } from '@/features/catalogue/mulch-materials/components/MulchCataloguePanel';
import { PlantCataloguePanel } from '@/features/catalogue/plants/components/PlantCataloguePanel';
import { ProductCataloguePanel } from '@/features/catalogue/products/components/ProductCataloguePanel';
import { ReferenceCataloguePanel } from '@/features/catalogue/reference/components/ReferenceCataloguePanel';
import { SeedMixturePanel } from '@/features/catalogue/seed-mixtures/components/SeedMixturePanel';
import { CatalogueTransferPanel } from '@/features/catalogue/transfer/components/CatalogueTransferPanel';
import { catalogueGroups, catalogueSection, catalogueSectionIds } from '@/features/catalogue/utils/catalogueSections';
import type { CatalogueSectionId } from '@/features/catalogue/utils/catalogueSections';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useBackStep } from '@/shared/navigation/AddressProvider';
import { backLevels } from '@/shared/navigation/backSteps';
import { HeaderMenu } from '@/shared/navigation/HeaderMenu';
import { usePageBackRegistry } from '@/shared/navigation/pageBackContext';
import { PageBackScope } from '@/shared/navigation/PageBackScope';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';
import { useTabTitle } from '@/shared/navigation/useTabTitle';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';
import { BackButton } from '@/shared/ui/BackButton';
import { EditorScreen } from '@/shared/ui/EditorScreen';
import { FieldScope } from '@/shared/ui/FieldScope';
import { Hint } from '@/shared/ui/Hint';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';
import { Select } from '@/shared/ui/Select';

import { AdminCheckAlert } from './AdminCheckAlert';
import { CatalogueBackLine } from './CatalogueBackLine';
import { CatalogueNavigation } from './CatalogueNavigation';

export type CatalogueContentProps = { onBack: () => void; backLabel?: string };

export function CatalogueContent({ onBack, backLabel }: CatalogueContentProps) {
  const { t } = useI18n();
  useTabTitle(t('catalogue.title'));
  const phoneLayout = usePhoneLayout();
  const navigation = useWorkspaceNavigation();
  const screenShown = use(ScreenShownScope);
  const admin = useCatalogueAdmin();
  const listLabel = useListLabel();
  const { back: entryBack, register: registerBack } = usePageBackRegistry();
  // The refs are taken out of what the hook answers: the compiler reads them only so.
  const { section, visited, browsing, restart, scroller, heading } = useCatalogueSections(entryBack);
  const visibleGroups = catalogueGroups.filter((item) => !('admin' in item) || admin.value);
  const { label, group } = catalogueSection(section);
  const { trail, showList } = browsing;
  // The phone's Back closes the entry that is open, as the catalogue's own Back does.
  useBackStep(backLevels.detail, entryBack);
  return (
    <EditorScreen
      toolbar={null}
      header={
        <PageHeader
          back={<BackButton label={backLabel ?? t('gardens.back')} onClick={() => navigation.requestLeave(onBack)} />}
          actions={<HeaderMenu helpTopic="catalogue" />}
        >
          <PageTitle title={t('catalogue.title')} subtitle={t(label)} />
        </PageHeader>
      }
    >
      <div ref={scroller} data-page-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div
          className={
            phoneLayout
              ? 'phone-content space-y-6'
              : 'mx-auto max-w-4xl space-y-5 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6'
          }
        >
          {phoneLayout && (
            <Select
              className="w-full"
              aria-label={t('catalogue.sections')}
              value={section}
              values={catalogueSectionIds}
              onChoose={(next) => showList(next)}
            >
              {visibleGroups.map((item) => (
                <optgroup key={item.label} label={t(item.label)}>
                  {item.sections
                    .filter((entry) => !('admin' in entry) || admin.value)
                    .map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {t(entry.label)}
                      </option>
                    ))}
                </optgroup>
              ))}
            </Select>
          )}
          <AdminCheckAlert />
          {!phoneLayout && (
            <>
              <Hint size="sm">{t('catalogue.description')}</Hint>
              <CatalogueNavigation
                shown={visibleGroups}
                group={group}
                section={section}
                admin={admin.value}
                onChoose={(next) => showList(next)}
              />
            </>
          )}
          {entryBack && (
            <CatalogueBackLine
              back={entryBack}
              list={
                // Back along a trail may lead to another entry or another section's list.
                trail && (trail.earlier.length > 0 || trail.origin !== section)
                  ? { label: listLabel(section), onClick: () => showList(section) }
                  : undefined
              }
            />
          )}
          <h2
            ref={heading}
            tabIndex={-1}
            id="catalogue-heading"
            className={phoneLayout ? 'sr-only focus:outline-none' : 'text-lg font-semibold focus:outline-none'}
          >
            {t(label)}
          </h2>
          {visited.map((item) => (
            <FieldScope key={item} prefix={item !== section ? `hidden-${item}-` : ''}>
              <PageBackScope enabled={item === section} register={registerBack} defaultLabel={listLabel(item)}>
                <section
                  hidden={item !== section}
                  inert={item !== section}
                  aria-label={t(catalogueSection(item).label)}
                >
                  {/* A visited section stays mounted, with its search; hidden, the sheets it has open close. */}
                  <ScreenShownScope value={screenShown && item === section}>
                    <CatalogueBrowsingContext value={browsing}>
                      <SectionPanel section={item} onImported={() => restart('transfer')} />
                    </CatalogueBrowsingContext>
                  </ScreenShownScope>
                </section>
              </PageBackScope>
            </FieldScope>
          ))}
        </div>
      </div>
    </EditorScreen>
  );
}

// The panel that lists and edits the entries of one section.
function SectionPanel({ section, onImported }: { section: CatalogueSectionId; onImported: () => void }) {
  if (section === 'families' || section === 'plants') return <PlantCataloguePanel section={section} />;
  if (section === 'seed_mixtures') return <SeedMixturePanel />;
  if (section === 'materials') return <MulchCataloguePanel />;
  if (section === 'products' || section === 'product_categories') return <ProductCataloguePanel section={section} />;
  if (section === 'transfer') return <CatalogueTransferPanel onImported={onImported} />;
  return <ReferenceCataloguePanel section={section} />;
}
