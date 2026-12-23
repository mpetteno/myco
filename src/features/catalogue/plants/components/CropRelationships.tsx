import { companionTargetKey } from '@/domain/catalogue/catalogue';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { CropEditorActions, CropEditorView } from '@/features/catalogue/plants/types/cropEditorView';
import type { EditorRow, RelationshipTable } from '@/features/catalogue/plants/utils/cropEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { inTextOrder } from '@/shared/i18n/textOrder';

import { RelationshipLists } from './RelationshipLists';

type Props = {
  table: RelationshipTable;
  /** The draft's rows of `table`. */
  rows: readonly EditorRow[];
  view: CropEditorView;
  actions: CropEditorActions;
};

export function CropRelationships({ table, rows, view, actions }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const { initialDraft, catalogue, cropId, family, admin, locked } = view;
  const byLabel = <Choice extends { readonly label: string }>(choices: readonly Choice[]): Choice[] =>
    inTextOrder(choices, (choice) => choice.label, locale);
  const linkChoices = [
    ...byLabel(
      catalogue.crops.map((row) => ({
        value: companionTargetKey({ kind: 'crop', id: row.id }),
        label: display.name('crops', row),
        familyId: row.id === cropId ? family?.id : row.familyId,
      })),
    ),
    // A crop's cultivars together: the label starts with the crop's name.
    ...byLabel(
      (catalogue.cultivars ?? []).map((row) => {
        const parent = catalogue.crops.find((item) => item.id === row.cropId);
        return {
          value: companionTargetKey({ kind: 'cultivar', id: row.id }),
          label: `${parent ? display.field('crops', { id: parent.id }, 'name', parent.name) : ''} · ${display.field('plant_cultivars', { id: row.id }, 'name', row.name)}`,
          familyId: row.cropId === cropId ? family?.id : parent?.familyId,
        };
      }),
    ),
    ...byLabel(
      catalogue.families.map((row) => ({
        value: companionTargetKey({ kind: 'family', id: row.id }),
        label: `${display.name('plant_families', row)} · ${t('catalogue.label.family')}`,
        familyId: row.id,
      })),
    ),
  ];
  return (
    <RelationshipLists
      table={table}
      rows={rows}
      initialDraft={initialDraft}
      linkChoices={linkChoices}
      editable={admin}
      pending={locked}
      rotationFamilyId={table === 'rotation_rules' ? family?.id : undefined}
      actions={actions}
    />
  );
}
