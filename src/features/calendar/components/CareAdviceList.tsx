import type { CareAdviceRow } from '@/domain/calendar/careDue';
import { careKindLabels } from '@/domain/catalogue/referenceOptions';
import { careCropsText, careName } from '@/features/calendar/utils/careText';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { faintText, subduedText } from '@/shared/ui/classNames';
import { Disclosure } from '@/shared/ui/Disclosure';

type Props = {
  rows: readonly CareAdviceRow[];
  /** Folded under a line that counts the advice, where the list stands among other work; else the list alone. */
  folded?: boolean;
};

/** The care that is advice alone: what the catalogue says of the crops, with no day to do it on. */
export function CareAdviceList({ rows, folded = false }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const words = { t, locale, display };
  if (!rows.length) return null;
  const list = (
    <ul className="space-y-2">
      {rows.map((row) => {
        const { rule } = row;
        const notes = display.field('care_rules', { id: rule.id }, 'notes', rule.notes);
        const condition = display.field('care_rules', { id: rule.id }, 'condition_notes', rule.condition_notes);
        return (
          <li key={rule.id} className="space-y-1 break-words">
            <p className={faintText}>{t(careKindLabels[rule.kind])}</p>
            <strong className="block leading-snug">{careName(row, words)}</strong>
            <p>{careCropsText(row, words)}</p>
            {notes && <p className={subduedText}>{notes}</p>}
            {condition && <p className={subduedText}>{condition}</p>}
          </li>
        );
      })}
    </ul>
  );
  if (!folded) return list;
  return (
    <Disclosure inline className="text-sm" title={t('care.adviceCount', { count: rows.length })}>
      {list}
    </Disclosure>
  );
}
