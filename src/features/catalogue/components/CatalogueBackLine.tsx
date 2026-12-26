import { useI18n } from '@/shared/i18n/I18nProvider';
import type { PageBackAction } from '@/shared/navigation/pageBackContext';
import { BackButton } from '@/shared/ui/BackButton';
import { Button } from '@/shared/ui/Button';

type Props = {
  /** The Back of the entry open, named for where it goes. */
  back: PageBackAction;
  /** The way to the list of the section shown, when Back goes elsewhere. */
  list?: { label: string; onClick: () => void };
};

/**
 * The catalogue's own Back, under its sections while an entry is open: it stays at the top of
 * the page as the entry scrolls. The arrow of the page's header leaves the catalogue.
 */
export function CatalogueBackLine({ back, list }: Props) {
  const { t } = useI18n();
  return (
    <nav
      aria-label={t('catalogue.backLine')}
      data-catalogue-back
      className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center justify-between gap-x-2 border-b border-stone-200 bg-stone-50 px-2 sm:-mx-6 sm:px-4 dark:border-stone-800 dark:bg-stone-950"
    >
      <BackButton {...back} showLabel />
      {list && (
        <Button variant="link" type="button" onClick={list.onClick}>
          {list.label}
        </Button>
      )}
    </nav>
  );
}
