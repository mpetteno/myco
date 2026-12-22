import type { CropEditorActions, CropEditorView } from '@/features/catalogue/plants/types/cropEditorScope';
import type { EditorRow } from '@/features/catalogue/plants/utils/cropEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { CropDepthRow } from './CropDepthRow';
import { CropEditorSection } from './CropEditorSection';

type Props = {
  editor: CropEditorView;
  /** The draft's depth rows. */
  rows: readonly EditorRow[];
  actions: CropEditorActions;
};

export function CropDepthsSection({ editor, rows, actions }: Props) {
  const { t } = useI18n();
  return (
    <CropEditorSection
      id="crop-depths-heading"
      title={t('catalogue.label.planting_depths')}
      description={t('catalogue.depthPageHint')}
    >
      <div className="space-y-3">
        {rows.map((row) => (
          <CropDepthRow key={row.key} editor={editor} row={row} actions={actions} />
        ))}
      </div>
    </CropEditorSection>
  );
}
