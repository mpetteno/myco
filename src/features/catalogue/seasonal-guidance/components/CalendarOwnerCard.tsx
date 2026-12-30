import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { CalendarOwner } from '@/features/catalogue/seasonal-guidance/types/seasonalGuidance';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { CalendarEntryItem } from './CalendarEntryItem';

type Props = {
  owner: CalendarOwner;
  references: ReferenceTablesWithCrops;
  annual: boolean;
  onOpen: (owner: CalendarOwner) => void;
  /** Starts a plan for the crop, where the calendar offers it. */
  onPlan?: (title: string) => void;
};

export function CalendarOwnerCard({ owner, references, annual, onOpen, onPlan }: Props) {
  const { t } = useI18n();
  return (
    <li className="space-y-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-700 dark:bg-stone-900">
      <h3 className="text-lg font-semibold break-words">
        <button
          type="button"
          className="min-h-11 cursor-pointer text-left text-green-800 underline underline-offset-4 dark:text-green-400"
          onClick={() => onOpen(owner)}
        >
          {owner.name}
        </button>
      </h3>
      <ul className="space-y-3">
        {owner.entries.map((entry) => (
          <CalendarEntryItem
            key={entry.id}
            entry={entry}
            references={references}
            forCultivar={!!owner.cultivarId}
            annual={annual}
          />
        ))}
      </ul>
      <Button
        variant="secondary"
        aria-label={t('catalogue.viewDetailsOf', { name: owner.name })}
        onClick={() => onOpen(owner)}
      >
        {t('catalogue.viewDetails')}
      </Button>
      {onPlan && (
        <Button
          variant="secondary"
          aria-label={t('seasonal.planNamed', { name: owner.name })}
          onClick={() => onPlan(t('seasonal.planFor', { name: owner.name }))}
        >
          {t('seasonal.plan')}
        </Button>
      )}
    </li>
  );
}
