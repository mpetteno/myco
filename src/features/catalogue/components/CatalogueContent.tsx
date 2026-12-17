import { use, useState, useRef } from 'react';

import { useCatalogueAdmin } from '@/features/catalogue/hooks/useCatalogueAdmin';
import { catalogueGroups, catalogueSectionIds, sectionLabel } from '@/features/catalogue/utils/catalogueSections';
import type { CatalogueSectionId } from '@/features/catalogue/utils/catalogueSections';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { usePageBackRegistry } from '@/shared/navigation/pageBackContext';
import { PageBackScope } from '@/shared/navigation/PageBackScope';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { BackButton } from '@/shared/ui/BackButton';
import { Button } from '@/shared/ui/Button';
import { EditorScreen } from '@/shared/ui/EditorScreen';
import { FieldScope } from '@/shared/ui/FieldScope';
import { Hint } from '@/shared/ui/Hint';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';
import { Select } from '@/shared/ui/Select';
import { StatusText } from '@/shared/ui/StatusText';

import { CatalogueNavigation } from './CatalogueNavigation';
import { CatalogueSectionPanel } from './CatalogueSectionPanel';

export type CatalogueContentProps = { onBack: () => void; backLabel?: string };

export function CatalogueContent({ onBack, backLabel }: CatalogueContentProps) {
  const { t } = useI18n();
  const phone = usePhoneLayout();
  const navigation = useWorkspaceNavigation()!;
  const [section, setSection] = useState<CatalogueSectionId>('families');
  const [visited, setVisited] = useState<readonly CatalogueSectionId[]>(['families']);
  const screenShown = use(ScreenShownScope);
  const admin = useCatalogueAdmin();
  const { back: detailBack, register: registerBack } = usePageBackRegistry();
  const scroller = useRef<HTMLDivElement>(null);
  const positions = useRef<Partial<Record<CatalogueSectionId, number>>>({});
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = catalogueGroups.filter((item) => !('admin' in item) || admin.value);
  const group = catalogueGroups.find((item) => item.sections.some((item) => item.id === section))!;
  const label = sectionLabel(section);
  // A detail takes over Back while it is open.
  const back = detailBack ?? {
    label: backLabel ?? t('catalogue.backToGardens'),
    onClick: () => navigation.request(onBack),
  };
  function choose(next: CatalogueSectionId) {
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
          back={<BackButton {...back} />}
          actions={
            <>
              <ThemeToggle />
              <WorkspaceNav />
            </>
          }
        >
          <PageTitle title={t('catalogue.title')} subtitle={t(label)} />
        </PageHeader>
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
              values={catalogueSectionIds}
              onChoose={choose}
            >
              {shown.map((item) => (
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
          {admin.failed && (
            <div className="space-y-2">
              <StatusText alert>{t('catalogue.adminCheckFailed')}</StatusText>
              <Button variant="secondary" width="auto" onClick={admin.retry}>
                {t('translation.retry')}
              </Button>
            </div>
          )}
          {!phone && (
            <>
              <Hint size="sm">{t('catalogue.description')}</Hint>
              <CatalogueNavigation
                shown={shown}
                group={group}
                section={section}
                admin={admin.value}
                onChoose={choose}
              />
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
                <section hidden={item !== section} inert={item !== section} aria-label={t(sectionLabel(item))}>
                  {/* A visited section stays mounted, as it was left; hidden, the sheets it has open close. */}
                  <ScreenShownScope value={screenShown && item === section}>
                    <CatalogueSectionPanel section={item} onImported={() => setVisited(['transfer'])} />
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
