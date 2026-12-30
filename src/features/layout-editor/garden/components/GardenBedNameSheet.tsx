import type { GardenEditorModel } from '@/features/layout-editor/garden/types/gardenEditor';
import { bedNaming } from '@/features/layout-editor/garden/utils/bedNaming';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { BedNameSheet } from './BedNameSheet';

type Props = { editor: GardenEditorModel };

/** Renames the selected bed of a draft. */
export function GardenBedNameSheet({ editor }: Props) {
  const { t } = useI18n();
  const { view, send, layout, selectedBed: bed, draft } = editor;
  if (view.panel !== 'rename-bed' || !bed || draft?.bedNames.status !== 'ready') return null;
  const naming = bedNaming(bed, draft.bedNames.recorded, layout);
  return (
    <BedNameSheet
      key={bed.id}
      bed={bed}
      help={t(naming.recorded ? 'editor.renameBedHelp' : 'editor.renameDraftBedHelp')}
      onSave={naming.save}
      onReload={naming.onReload}
      onClose={() => send({ type: 'panelClosed' })}
    />
  );
}
