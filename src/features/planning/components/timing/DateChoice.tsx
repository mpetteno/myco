import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { formatDay } from '@/shared/units/days';

type Props = {
  suggestedDay?: string;
  date: string;
  /** Takes the suggested day as the activity's date. */
  onSuggested: (day: string) => void;
  onClear: () => void;
};

/** The suggested-date shortcut and the chosen date with its clear link. */
export function DateChoice({ suggestedDay, date, onSuggested, onClear }: Props) {
  const { t, locale } = useI18n();
  if (!suggestedDay && !date) return null;
  return (
    <div className="flex flex-col items-start gap-x-4 gap-y-1 lg:@[30rem]/activity-card:flex-row lg:@[30rem]/activity-card:flex-wrap lg:@[30rem]/activity-card:items-center">
      {suggestedDay && (
        <Button
          type="button"
          width="auto"
          variant="secondary"
          disabled={date === suggestedDay}
          className="max-w-full wrap-anywhere"
          onClick={() => onSuggested(suggestedDay)}
        >
          {t('planning.useSuggestedDate', { date: formatDay(suggestedDay, locale) })}
        </Button>
      )}
      {date && (
        <div className="flex flex-wrap items-center gap-x-3">
          <p className="text-sm font-medium">{t('planning.selectedDate', { date: formatDay(date, locale) })}</p>
          <button type="button" className="min-h-11 cursor-pointer text-sm underline" onClick={onClear}>
            {t('planning.clearDate')}
          </button>
        </div>
      )}
    </div>
  );
}
