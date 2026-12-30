import type { ProductCategory } from '@/domain/catalogue/productCatalogue';
import type { CareRule } from '@/domain/catalogue/referenceTables';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { CareRuleEditing } from '@/features/catalogue/plants/types/careRuleEditing';
import { careRuleProblem } from '@/features/catalogue/plants/utils/careRuleDraft';
import type { EditorRow } from '@/features/catalogue/plants/utils/cropEditor';
import { careRuleName } from '@/features/catalogue/plants/utils/cropValues';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { dangerText, faintText } from '@/shared/ui/classNames';

import { CareRuleFields } from './CareRuleFields';
import { CareRuleLine } from './CareRuleLine';
import { EditorRowDisclosure } from './EditorRowDisclosure';

type Props = {
  row: EditorRow;
  /** The place of the rule in the list, which names it until it has a name. */
  number: number;
  categories: readonly ProductCategory[];
  editing: CareRuleEditing;
};

// A family's rules replace none.
const noRules: readonly CareRule[] = [];

/**
 * One care rule of a form: its fields, or one line when the entry leaves the rule out or the save
 * takes it away. A rule the entry inherits becomes its own version once a field changes.
 */
export function CareRuleEditor({ row, number, categories, editing }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const { disabled, inherited, change, remove } = editing;
  const rules = inherited?.rules ?? noRules;
  const name = careRuleName(row, rules, { t, display, locale }) || t('catalogue.careNumber', { number });
  // A rule left out when the draft was loaded is a saved row: applying it again removes that row.
  const savedLeftOut = inherited?.initialDraft.rows.find((item) => item.key === row.key)?.values.applies === 'false';
  const setApplies = (applies: boolean) => change(row.key, { values: { ...row.values, applies: String(applies) } });
  if (row.removed)
    return (
      <CareRuleLine
        text={t(savedLeftOut ? 'catalogue.careWillApplyAgain' : 'catalogue.willRemove', { name })}
        action={t('catalogue.undo')}
        actionLabel={t('catalogue.undoRemoval', { name })}
        disabled={disabled}
        onAction={() => change(row.key, { removed: false })}
      />
    );
  if (row.values.applies === 'false')
    return (
      <CareRuleLine
        text={t('catalogue.careSwitchedOff', { name })}
        action={t(savedLeftOut ? 'catalogue.careApplyAgain' : 'catalogue.undo')}
        actionLabel={t('catalogue.careApplyAgainNamed', { name })}
        disabled={disabled}
        onAction={() => (savedLeftOut ? remove(row.key) : setApplies(true))}
      />
    );
  const replaced = rules.find((rule) => rule.id === row.values.replaces_id);
  const family = inherited?.catalogue.families.find((item) => item.id === replaced?.family_id);
  const crop = inherited?.catalogue.crops.find((item) => item.id === replaced?.crop_id);
  const owner = (family && display.name('plant_families', family)) ?? (crop && display.name('crops', crop));
  // A rule that cannot be saved says why on its closed line, which the message under the form cannot show.
  const problem = careRuleProblem([row]);
  return (
    <EditorRowDisclosure
      row={row}
      label={name}
      summary={problem && <span className={dangerText}>{t(problem)}</span>}
      initialDraft={inherited?.initialDraft}
      disabled={disabled}
      onRemove={row.inherited ? undefined : () => remove(row.key)}
    >
      {owner && (
        <p className={faintText}>
          {t(row.inherited ? 'catalogue.careFrom' : 'catalogue.careVariantOf', { name: owner })}
        </p>
      )}
      <CareRuleFields
        row={row}
        categories={categories}
        disabled={disabled}
        onChange={(changed) => change(row.key, { values: { ...row.values, ...changed } })}
      />
      {replaced && (
        <Button
          type="button"
          variant="link"
          disabled={disabled}
          aria-label={t('catalogue.careSwitchOffNamed', { name })}
          onClick={() => setApplies(false)}
        >
          {t('catalogue.careSwitchOff')}
        </Button>
      )}
    </EditorRowDisclosure>
  );
}
