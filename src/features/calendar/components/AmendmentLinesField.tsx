import { MAX_AMENDMENT_LINES } from '@/domain/activities/amendments';
import type { AmendmentToSpread, NumberedArea } from '@/domain/activities/amendments';
import { amendmentPlace, amendmentTotals } from '@/features/calendar/utils/amendmentText';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { dividedList, mutedText } from '@/shared/ui/classNames';
import { Disclosure } from '@/shared/ui/Disclosure';
import { IconButton } from '@/shared/ui/IconButton';
import { formatMass } from '@/shared/units/mass';

import { AmendmentAddForm } from './AmendmentAddForm';
import { AmendmentAmountField } from './AmendmentAmountField';

type Props = {
  lines: readonly AmendmentToSpread[];
  /** The areas of the bed, as they are numbered. */
  areas: readonly NumberedArea[];
  onChange: (lines: readonly AmendmentToSpread[]) => void;
};

/** The materials to spread on a bed, or spread there: their amounts can be changed, and lines removed or added, up to the most an activity keeps. */
export function AmendmentLinesField({ lines, areas, onChange }: Props) {
  const { t, locale } = useI18n();
  const totals = amendmentTotals(lines);
  return (
    <div className="space-y-2 text-sm">
      {lines.length ? (
        <ul className={dividedList}>
          {lines.map((line) => {
            const place = amendmentPlace(
              areas.filter((area) => line.areaIds.includes(area.id)),
              t,
              locale,
            );
            const names = { material: line.name, place };
            return (
              <li
                key={line.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2 @lg/dressing:grid-cols-[minmax(0,1fr)_14rem_auto]"
              >
                <span className="min-w-0 break-words">
                  <strong className="block font-medium">{line.name}</strong>
                  <span className={mutedText}>{place}</span>
                </span>
                <span className="@lg/dressing:order-last">
                  <IconButton
                    label={t('amendment.remove', names)}
                    onClick={() => onChange(lines.filter((other) => other !== line))}
                  >
                    <span aria-hidden="true">✕</span>
                  </IconButton>
                </span>
                <div className="col-span-2 @lg/dressing:col-span-1">
                  <AmendmentAmountField
                    grams={line.grams}
                    label={t('amendment.amountOf', names)}
                    unitLabel={t('amendment.unitOf', names)}
                    onChange={(grams) => onChange(lines.map((other) => (other === line ? { ...line, grams } : other)))}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={mutedText}>{t('amendment.nothingChosen')}</p>
      )}
      {lines.length > 1 && (
        <p>
          <strong className="font-medium">{t('amendment.bedTotal')}:</strong>{' '}
          {[...totals].map(([name, grams]) => `${formatMass(grams, locale)} ${name}`).join(' · ')}
        </p>
      )}
      {lines.length < MAX_AMENDMENT_LINES && (
        <Disclosure inline title={t('amendment.manual')}>
          <AmendmentAddForm areas={areas} onAdd={(line) => onChange([...lines, line])} />
        </Disclosure>
      )}
    </div>
  );
}
