import { targetKey } from '@/domain/catalogue/catalogue';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { CropEditorActions, CropEditorView } from '@/features/catalogue/plants/types/cropEditorScope';
import type { EditorRow, RelationshipTable } from '@/features/catalogue/plants/utils/cropEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { RelationshipLists } from './RelationshipLists';

type Props = {
  table: RelationshipTable;
  /** The draft's rows of `table`. */
  rows: readonly EditorRow[];
  editor: CropEditorView;
  actions: CropEditorActions;
};

export function CropRelationships({ table, rows, editor, actions }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const { initial, catalogue, cropId, family, admin, locked } = editor;
  const targets = [
    ...catalogue.plants.map((row) => ({
      value: targetKey({ kind: 'plant', id: row.id }),
      label: display.name('crops', row),
      familyId: row.id === cropId ? family?.id : row.familyId,
    })),
    // A crop's varieties together: by the label, which starts with the crop's name.
    ...(catalogue.cultivars ?? [])
      .map((row) => {
        const parent = catalogue.plants.find((item) => item.id === row.cropId);
        return {
          value: targetKey({ kind: 'cultivar', id: row.id }),
          label: `${parent ? display.field('crops', { id: parent.id }, 'name', parent.name) : ''} · ${display.field('plant_cultivars', { id: row.id }, 'name', row.name)}`,
          familyId: row.cropId === cropId ? family?.id : parent?.familyId,
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label)),
    ...catalogue.families.map((row) => ({
      value: targetKey({ kind: 'family', id: row.id }),
      label: `${display.name('plant_families', row)} · ${t('catalogue.label.family')}`,
      familyId: row.id,
    })),
  ];
  return (
    <RelationshipLists
      table={table}
      rows={rows}
      initial={initial}
      targets={targets}
      editable={admin}
      pending={locked}
      rotationFamilyId={table === 'rotation_rules' ? family?.id : undefined}
      actions={actions}
    />
  );
}
