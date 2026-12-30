import type { CareRuleEditing } from '@/features/catalogue/plants/types/careRuleEditing';
import { careSummary } from '@/features/catalogue/plants/utils/blockSummaries';
import type { EditorRow } from '@/features/catalogue/plants/utils/cropEditor';
import { useProductCatalogue } from '@/features/catalogue/products/hooks/useProductCatalogue';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';

import { CareRuleEditor } from './CareRuleEditor';
import { CropEditorSection } from './CropEditorSection';

type Props = {
  /** The id of the section's heading. */
  id: string;
  /** What the rules of this entry are for, said under the heading. */
  description: string;
  /** The draft's care rules: the entry's own and those it inherits. None while they are still being read. */
  rows: readonly EditorRow[] | undefined;
  editing: CareRuleEditing;
};

/**
 * The care rules of a form, of a crop, a cultivar or a family: each with its fields, one left out
 * or taken away by the save as a line, and the way to add one.
 */
export function CareRulesSection({ id, description, rows, editing }: Props) {
  const { t } = useI18n();
  const { catalogue: products } = useProductCatalogue();
  const loading = t('catalogue.loadingReference');
  return (
    <CropEditorSection
      id={id}
      title={t('catalogue.careRules')}
      summary={rows ? careSummary(rows, t) : loading}
      description={description}
    >
      {!rows && <Hint size="sm">{loading}</Hint>}
      {rows && (
        <div className="space-y-4">
          {rows.map((row, index) => (
            <CareRuleEditor
              key={row.key}
              row={row}
              number={index + 1}
              categories={products?.categories ?? []}
              editing={editing}
            />
          ))}
          {!rows.length && <Hint size="sm">{t('catalogue.noCareRules')}</Hint>}
          <Button type="button" variant="secondary" disabled={editing.disabled} onClick={editing.add}>
            {t('catalogue.addCareRule')}
          </Button>
        </div>
      )}
    </CropEditorSection>
  );
}
