/*
 * The families or the crops of the plant catalogue that a search finds, in the order of their
 * names in the reader's language, each with View or Edit and, for an administrator, Remove.
 */

import type { Catalogue, PlantFamily, PlantType } from '@/domain/catalogue/catalogue';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { searchEntries } from '@/features/catalogue/utils/catalogueList';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';

import { CatalogueEntryRow } from './CatalogueEntryRow';

/** Which list of the plant catalogue a section shows. */
export type PlantListKind = 'families' | 'plants';

/** An entry of one of those lists. */
export type PlantListEntry = PlantFamily | PlantType;

type Props = {
  readonly data: Catalogue;
  readonly kind: PlantListKind;
  readonly search: string;
  readonly isAdmin: boolean;
  /** Opens the entry's page, with the entries the list shows, for its previous and next links. */
  readonly onOpen: (entry: PlantListEntry, shown: readonly PlantListEntry[]) => void;
  readonly onRemove: (entry: PlantListEntry) => void;
};

/** The entries of the list that the search finds. */
export function CatalogueEntries({ data, kind, search, isAdmin, onOpen, onRemove }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const table = kind === 'families' ? 'plant_families' : 'crops';
  const nameOf = (entry: PlantListEntry) => display.name(table, entry);
  const shown: readonly PlantListEntry[] =
    kind === 'families'
      ? searchEntries(data.families, {
          search,
          locale,
          name: nameOf,
          texts: (item) => [item.name, display.field(table, { id: item.id }, 'notes', item.notes)],
        })
      : searchEntries(data.plants, {
          search,
          locale,
          name: nameOf,
          texts: (item) => [
            item.name,
            display.field(table, { id: item.id }, 'notes', item.notes),
            item.scientificName,
            data.families.find((family) => family.id === item.familyId)?.name,
          ],
        });
  if (!shown.length)
    return <Hint size="sm">{search ? t('translation.noMatches') : t('translation.noEntriesYet')}</Hint>;
  return (
    <ul className="space-y-3">
      {shown.map((entry) => {
        const title = nameOf(entry);
        return (
          <CatalogueEntryRow
            key={entry.id}
            title={title}
            actions={
              <>
                <Button
                  variant="secondary"
                  data-detail-entry={entry.id}
                  aria-label={t(isAdmin ? 'translation.editNamed' : 'translation.viewNamed', { name: title })}
                  onClick={() => onOpen(entry, shown)}
                >
                  {t(isAdmin ? 'catalogue.edit' : 'translation.view')}
                </Button>
                {isAdmin && (
                  <Button
                    type="button"
                    variant="danger"
                    aria-label={t('catalogue.removeNamed', { name: title })}
                    onClick={() => onRemove(entry)}
                  >
                    {t('catalogue.remove')}
                  </Button>
                )}
              </>
            }
          />
        );
      })}
    </ul>
  );
}
