import { MAX_CARE_DAYS, MAX_CARE_SOURCE_LENGTH } from '@/domain/catalogue/careRules';
import type { ProductCategory } from '@/domain/catalogue/productCatalogue';
import { careKinds } from '@/domain/catalogue/referenceOptions';
import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { MonthField } from '@/features/catalogue/components/MonthField';
import { TranslatedTextField } from '@/features/catalogue/localization/components/TranslatedTextField';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { CatalogueLanguageTarget } from '@/features/catalogue/localization/types/catalogueLanguageTarget';
import { mulchAdviceOf } from '@/features/catalogue/plants/utils/careRuleDraft';
import { careDayFields, mulchDayFields } from '@/features/catalogue/plants/utils/careRuleFields';
import type { EditorRow } from '@/features/catalogue/plants/utils/cropEditor';
import { formText } from '@/features/catalogue/plants/utils/cropEditor';
import { storedOptionText } from '@/features/catalogue/reference/utils/storedOptionText';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { inTextOrder } from '@/shared/i18n/textOrder';
import { Hint } from '@/shared/ui/Hint';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';

import { MulchRuleFields } from './MulchRuleFields';

type Props = {
  /** The rule as the draft holds it: the entry's own, or a copy of one it inherits. */
  row: EditorRow;
  categories: readonly ProductCategory[];
  disabled: boolean;
  /** Changes some of the rule's values. */
  onChange: (values: Record<string, string>) => void;
};

type TextProps = Pick<Props, 'row' | 'disabled' | 'onChange'> & {
  /** The column the field edits. */
  name: string;
  /** The field's label, in the reader's language. */
  label: string;
  required?: boolean;
};

const seasonKeys = ['start_month', 'end_month'] as const;

/**
 * The fields of one care rule: what it is, its days from planting, its kind of product, its season,
 * its notes and, for a care done in two, its second step. A mulch rule says whether to mulch and
 * with what in place of the product.
 */
export function CareRuleFields({ row, categories, disabled, onChange }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const { values } = row;
  const text = { row, disabled, onChange };
  const choices = inTextOrder(
    categories.map((category) => ({ id: category.id, label: display.productCategory(category) })),
    (choice) => choice.label,
    locale,
  );
  // The product catalogue may still be on its way: the category chosen keeps its place meanwhile.
  const unread = values.product_category_id && !choices.some((choice) => choice.id === values.product_category_id);
  // A mulch is laid once and spreads no product; a sheet counts no days, and "better without" has no time at all.
  const mulch = values.kind === 'mulch';
  const timed = !mulch || mulchAdviceOf(values) !== 'avoid';
  const dayFields = mulch ? mulchDayFields : careDayFields;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <SelectField
        id={`${row.key}-kind`}
        label={t('catalogue.label.care_kind')}
        required
        value={values.kind}
        disabled={disabled}
        values={careKinds}
        onChoose={(kind) => onChange({ kind })}
      >
        {careKinds.map((kind) => (
          <option key={kind} value={kind}>
            {storedOptionText(t, kind)}
          </option>
        ))}
      </SelectField>
      <CareTextField {...text} name="name" label={t('catalogue.label.name')} required />
      <CareTextField {...text} name="notes" label={t('catalogue.label.care_notes')} />
      {mulch && <MulchRuleFields {...text} />}
      {(timed && values.mulch_form !== 'sheet' ? dayFields : []).map((field) => (
        <NumberField
          key={field.key}
          id={`${row.key}-${field.key}`}
          label={t(field.label)}
          unit=""
          // The last day is not before the first time.
          min={field.key === 'end_days' ? firstDay(values) : field.min}
          max={field.max}
          step={1}
          value={values[field.key]}
          disabled={disabled}
          onChange={(event) => onChange({ [field.key]: event.target.value })}
        />
      ))}
      {!mulch && (
        <SelectField
          id={`${row.key}-product_category_id`}
          label={t('catalogue.label.care_product_category')}
          value={values.product_category_id}
          disabled={disabled}
          onChange={(event) => onChange({ product_category_id: event.target.value })}
        >
          <option value="">{t('catalogue.careNoProduct')}</option>
          {unread && <option value={values.product_category_id}>…</option>}
          {choices.map((choice) => (
            <option key={choice.id} value={choice.id}>
              {choice.label}
            </option>
          ))}
        </SelectField>
      )}
      {(timed ? seasonKeys : []).map((key) => (
        <MonthField
          key={key}
          id={`${row.key}-${key}`}
          label={t(key === 'start_month' ? 'catalogue.label.care_start_month' : 'catalogue.label.care_end_month')}
          empty={t('catalogue.careAnyMonth')}
          value={values[key]}
          disabled={disabled}
          onChange={(event) => onChange(season(values, key, event.target.value))}
        />
      ))}
      <CareTextField {...text} name="condition_notes" label={t('catalogue.label.care_condition')} />
      {!mulch && <CareStepFields {...text} />}
      <CareTextField {...text} name="source_url" label={t('catalogue.label.care_source')} />
    </div>
  );
}

// The second step of a care done in two: its name and its days after the first.
function CareStepFields(props: Pick<Props, 'row' | 'disabled' | 'onChange'>) {
  const { t } = useI18n();
  const { row, disabled, onChange } = props;
  return (
    <>
      <CareTextField {...props} name="then_name" label={t('catalogue.label.care_then_name')} />
      <NumberField
        id={`${row.key}-then_days`}
        label={t('catalogue.label.care_then_days')}
        unit=""
        min={1}
        max={MAX_CARE_DAYS}
        step={1}
        value={row.values.then_days}
        disabled={disabled}
        onChange={(event) => onChange({ then_days: event.target.value })}
      />
      <Hint size="sm" className="sm:col-span-2">
        {t('catalogue.careThenHint')}
      </Hint>
    </>
  );
}

// A text of the rule, with the language button of the saved rule it belongs to: the entry's own
// to translate, or the inherited one to read.
function CareTextField({ row, name, label, required, disabled, onChange }: TextProps) {
  const saved = row.original ?? row.source;
  const value = row.values[name];
  const field = { id: `${row.key}-${name}`, label, value, required, disabled };
  const language: CatalogueLanguageTarget = {
    entity: 'care_rules',
    current: saved,
    field: name,
    label,
    sourceValue: row.original ? value : formText(saved?.[name] ?? value),
    disabled,
    readOnly: !row.original,
  };
  return (
    <TranslatedTextField
      field={field}
      language={language}
      slot={row.key}
      entry={saved}
      shape={name.includes('notes') ? 'notes' : 'line'}
      placeholder=""
      maxLength={name === 'name' || name === 'then_name' ? MAX_NAME_LENGTH : MAX_CARE_SOURCE_LENGTH}
      onChange={(next) => onChange({ [name]: next })}
    />
  );
}

// The latest of the days a rule first asks on: after a transplant, and after a sowing when that differs.
const firstDay = (values: Record<string, string>): number =>
  Math.max(Number(values.start_days || 0), Number(values.sowing_start_days || 0));

// A season has both its months or neither: the other one follows the first that is chosen, and goes with it.
function season(
  values: Record<string, string>,
  key: (typeof seasonKeys)[number],
  month: string,
): Record<string, string> {
  const other = key === 'start_month' ? 'end_month' : 'start_month';
  return { [key]: month, [other]: month && (values[other] || month) };
}
