import type { CareRuleEditing } from '@/features/catalogue/plants/types/careRuleEditing';
import type { CropEditorActions, CropEditorView } from '@/features/catalogue/plants/types/cropEditorView';
import type { EditorRow } from '@/features/catalogue/plants/utils/cropEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { CareRulesSection } from './CareRulesSection';

type Props = {
  view: CropEditorView;
  /** The draft's care rules: the entry's own and those it inherits. */
  rows: readonly EditorRow[];
  actions: CropEditorActions;
};

/** The care rules of a crop or a cultivar in its editor, which stand on those of its family and its crop. */
export function CropCareRulesSection({ view, rows, actions }: Props) {
  const { t } = useI18n();
  const editing: CareRuleEditing = {
    disabled: view.locked,
    inherited: { rules: view.references.care_rules, catalogue: view.catalogue, initialDraft: view.initialDraft },
    add: actions.addCareRule,
    change: actions.changeRow,
    remove: actions.removeRow,
  };
  return (
    <CareRulesSection
      id="crop-care-rules-heading"
      description={t('catalogue.careRulesHint')}
      rows={rows}
      editing={editing}
    />
  );
}
