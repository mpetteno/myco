import type { CatalogueGroup, CatalogueSectionId } from '@/features/catalogue/utils/catalogueSections';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Props = {
  shown: readonly CatalogueGroup[];
  group: CatalogueGroup;
  section: CatalogueSectionId;
  admin: boolean;
  onChoose: (section: CatalogueSectionId) => void;
};

/** The wide-screen navigation of the catalogue: a button for each group, then the sections of the open one. */
export function CatalogueNavigation({ shown, group, section, admin, onChoose }: Props) {
  const { t } = useI18n();
  return (
    <>
      <nav
        aria-label={t('translation.groups')}
        className={`grid gap-2 ${shown.length > 3 ? 'grid-cols-4' : 'grid-cols-3'}`}
      >
        {shown.map((item) => (
          <Button
            key={item.label}
            variant={item === group ? 'primary' : 'secondary'}
            aria-current={item === group ? 'page' : undefined}
            onClick={() => onChoose(item.sections[0].id)}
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
              onClick={() => onChoose(item.id)}
            >
              {'admin' in item
                ? t('translation.configure', { name: t(item.label).toLocaleLowerCase() })
                : t(item.label)}
            </button>
          ))}
      </nav>
    </>
  );
}
