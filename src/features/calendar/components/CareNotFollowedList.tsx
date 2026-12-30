import type { CareLeftOut } from '@/features/calendar/types/careDue';
import { careName } from '@/features/calendar/utils/careText';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatList } from '@/shared/i18n/lists';
import { Button } from '@/shared/ui/Button';
import { Disclosure } from '@/shared/ui/Disclosure';

type Props = {
  rows: readonly CareLeftOut[];
  /** A choice is being sent. */
  disabled: boolean;
  onFollowAgain: (row: CareLeftOut) => void;
};

/** The care the garden does not follow, each with its crops and the way to follow it again. */
export function CareNotFollowedList({ rows, disabled, onFollowAgain }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  return (
    <Disclosure title={t('care.notFollowed', { count: rows.length })}>
      <ul className="space-y-2">
        {rows.map((row) => {
          const name = careName(row, { display });
          return (
            <li key={row.rule.id} className="flex items-center justify-between gap-2 text-sm">
              <span className="min-w-0 break-words">
                <strong className="block">{name}</strong>
                {formatList(
                  row.crops.map((crop) => display.name('crops', crop)),
                  locale,
                )}
              </span>
              <Button
                type="button"
                variant="link"
                disabled={disabled}
                aria-label={t('care.followAgainNamed', { name })}
                onClick={() => onFollowAgain(row)}
              >
                {t('care.followAgain')}
              </Button>
            </li>
          );
        })}
      </ul>
    </Disclosure>
  );
}
