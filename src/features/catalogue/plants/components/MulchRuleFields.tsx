import { mulchAdvices, mulchForms } from '@/domain/catalogue/referenceOptions';
import type { MulchAdvice } from '@/domain/catalogue/referenceOptions';
import { mulchAdviceOf } from '@/features/catalogue/plants/utils/careRuleDraft';
import type { EditorRow } from '@/features/catalogue/plants/utils/cropEditor';
import { storedOptionText } from '@/features/catalogue/reference/utils/storedOptionText';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';

type Props = {
  /** The mulch rule as the draft holds it. */
  row: EditorRow;
  disabled: boolean;
  /** Changes some of the rule's values. */
  onChange: (values: Record<string, string>) => void;
};

// What each advice does in the app, said under the choice.
const hints = {
  advised: 'catalogue.mulchHintAdvised',
  optional: 'catalogue.mulchHintOptional',
  avoid: 'catalogue.mulchHintAvoid',
} as const satisfies Record<MulchAdvice, TranslationKey>;

/** What only a mulch rule says: whether to mulch, and with a loose material or a sheet. */
export function MulchRuleFields({ row, disabled, onChange }: Props) {
  const { t } = useI18n();
  const { values } = row;
  const advice = mulchAdviceOf(values);
  return (
    <>
      <SelectField
        id={`${row.key}-mulch_advice`}
        label={t('catalogue.label.mulch_advice')}
        required
        value={advice}
        disabled={disabled}
        values={mulchAdvices}
        onChoose={(choice) => onChange({ mulch_advice: choice })}
      >
        {mulchAdvices.map((choice) => (
          <option key={choice} value={choice}>
            {storedOptionText(t, choice)}
          </option>
        ))}
      </SelectField>
      {advice !== 'avoid' && (
        <SelectField
          id={`${row.key}-mulch_form`}
          label={t('catalogue.label.mulch_form')}
          value={values.mulch_form}
          disabled={disabled}
          values={['', ...mulchForms]}
          onChoose={(form) => onChange({ mulch_form: form })}
        >
          <option value="">{t('catalogue.mulchAnyForm')}</option>
          {mulchForms.map((choice) => (
            <option key={choice} value={choice}>
              {storedOptionText(t, choice)}
            </option>
          ))}
        </SelectField>
      )}
      <div className="sm:col-span-2">
        <Hint>{t(hints[advice])}</Hint>
      </div>
    </>
  );
}
