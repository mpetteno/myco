import type { FamilyCare } from '@/features/catalogue/plants/hooks/useFamilyCare';
import type { CareRuleEditing } from '@/features/catalogue/plants/types/careRuleEditing';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { CareRulesSection } from './CareRulesSection';

type Props = {
  /** The rules of the family in the form, and the changes its fields make to them. */
  care: FamilyCare;
  disabled: boolean;
};

/**
 * The care rules of a family in its form, which inherit nothing. They are saved with the family,
 * by the form's own button.
 */
export function FamilyCareSection({ care, disabled }: Props) {
  const { t } = useI18n();
  const editing: CareRuleEditing = { disabled, add: care.add, change: care.change, remove: care.remove };
  return (
    <CareRulesSection
      id="family-care-rules-heading"
      description={t('catalogue.familyCareHint')}
      rows={care.ready ? care.rows : undefined}
      editing={editing}
    />
  );
}
