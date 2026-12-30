import type { CareRow } from '@/domain/calendar/careDue';
import type { CareWorkForm } from '@/features/calendar/hooks/useCareWorkForm';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { CheckboxField } from '@/shared/ui/CheckboxField';
import { fieldGroup } from '@/shared/ui/classNames';
import { formatArea } from '@/shared/units/area';

import { AmendmentAmountField } from './AmendmentAmountField';

type Props = {
  beds: CareRow['beds'];
  form: CareWorkForm;
};

/**
 * The beds of a row of care, each with its areas to tick and, once a material is chosen, the
 * amount of it for the areas ticked there.
 */
export function CareBedsField({ beds, form }: Props) {
  const { t, locale } = useI18n();
  return (
    <>
      {beds.map((bed) => {
        const ticked = form.areas[bed.id] ?? [];
        return (
          <fieldset key={bed.id} className={fieldGroup}>
            <legend className="px-1 text-sm font-semibold">{bed.name}</legend>
            {bed.areas.map((area) => (
              <CheckboxField
                key={area.id}
                label={[t('editor.areaNumber', { number: area.number }), area.name].filter(Boolean).join(' · ')}
                checked={ticked.includes(area.id)}
                onChange={() => form.toggleArea(bed.id, area.id)}
              />
            ))}
            {form.materialKey && ticked.length > 0 && (
              <div className="space-y-1 text-sm">
                <p>{t('care.amountFor', { ground: formatArea(form.groundOf(bed.id), locale) })}</p>
                <AmendmentAmountField
                  grams={form.amountOf(bed.id) ?? 0}
                  label={t('care.amountOf', { bed: bed.name })}
                  unitLabel={t('care.amountUnitOf', { bed: bed.name })}
                  onChange={(grams) => form.setAmount(bed.id, grams)}
                />
              </div>
            )}
          </fieldset>
        );
      })}
    </>
  );
}
