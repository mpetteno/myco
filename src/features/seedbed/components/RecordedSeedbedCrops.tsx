import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { RemainingCrop, SeedbedCropSelection } from '@/features/seedbed/types/recordedSeedbed';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { SeedbedEventDetails } from './SeedbedEventDetails';
import { SeedbedGrid } from './SeedbedGrid';

type Props = {
  groups: readonly RemainingCrop[];
  selected?: SeedbedEvent;
  disabled: boolean;
  cropSelection?: SeedbedCropSelection;
};

/** The crops left in the recorded seedbed, each with its plants and, when offered, its notes. */
export function RecordedSeedbedCrops({ groups, selected, disabled, cropSelection }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  return (
    <>
      {selected && <SeedbedEventDetails event={selected} />}
      {!groups.length && <p className="text-sm">{t('seedbed.noRemaining')}</p>}
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] items-start gap-4">
        {groups.map((group) => (
          <li
            key={group.key}
            className="min-w-0 space-y-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"
          >
            <h3 className="font-semibold break-words">
              {cropSelection ? (
                <Button
                  type="button"
                  variant="secondary"
                  aria-pressed={cropSelection.selected === group.key}
                  onClick={() => cropSelection.onSelect(cropSelection.selected === group.key ? undefined : group.key)}
                >
                  {display.plant(group.plant)}
                </Button>
              ) : (
                display.plant(group.plant)
              )}
            </h3>
            <SeedbedGrid linked={group.count} manual={0} />
            <p className="text-sm font-medium">{t('seedbed.remaining', { count: group.count })}</p>
            {cropSelection && (
              <Button
                type="button"
                variant="secondary"
                disabled={disabled}
                onClick={() =>
                  cropSelection.onNotes({
                    kind: 'seedbed_crop',
                    id: group.key,
                    label: display.plant(group.plant),
                  })
                }
              >
                {t('notes.title')}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
