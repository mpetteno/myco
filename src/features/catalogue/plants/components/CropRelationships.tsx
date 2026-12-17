import { targetKey } from '@/domain/catalogue/catalogue';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { CropDraftEdits, CropEditorView } from '@/features/catalogue/plants/types/cropEditorScope';
import type { RelationshipTable } from '@/features/catalogue/plants/utils/cropEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { RelationshipLists } from './RelationshipLists';

type Props = {
  table: RelationshipTable;
  editor: CropEditorView;
  edits: CropDraftEdits;
};

export function CropRelationships({ table, editor, edits }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const { draft, initial, data, catalogue, cropId, family, admin, locked } = editor;
  const targets = [
    ...catalogue.plants.map((row) => ({
      value: targetKey({ kind: 'plant', id: row.id }),
      label: display.name('crops', row),
      familyId: row.id === cropId ? family?.id : row.familyId,
    })),
    ...data.plant_cultivars.map((row) => {
      const parent = data.crops.find((item) => item.id === row.crop_id);
      return {
        value: targetKey({ kind: 'cultivar', id: row.id }),
        label: `${parent ? display.field('crops', { id: parent.id }, 'name', String(parent.name)) : ''} · ${display.field('plant_cultivars', { id: row.id }, 'name', String(row.name))}`,
        familyId: row.crop_id === cropId ? family?.id : (parent?.family_id as string | undefined),
      };
    }),
    ...catalogue.families.map((row) => ({
      value: targetKey({ kind: 'family', id: row.id }),
      label: `${display.name('plant_families', row)} · ${t('catalogue.label.family')}`,
      familyId: row.id,
    })),
  ];
  return (
    <RelationshipLists
      table={table}
      draft={draft}
      initial={initial}
      targets={targets}
      editable={admin}
      pending={locked}
      rotationFamilyId={table === 'rotation_rules' ? family?.id : undefined}
      onChange={edits.replace}
    />
  );
}
