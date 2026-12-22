import { automaticFamilyPredecessor } from '@/domain/catalogue/rotationRules';
import type { CropEditorActions } from '@/features/catalogue/plants/types/cropEditorScope';
import type { RelationshipScope } from '@/features/catalogue/plants/types/relationshipScope';
import type { CropDraft, EditorRow, RelationshipTable } from '@/features/catalogue/plants/utils/cropEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { RelationshipGroup } from './RelationshipGroup';

type Props = {
  table: RelationshipTable;
  /** The draft's rows of `table`. */
  rows: readonly EditorRow[];
  initial: CropDraft;
  targets: readonly { value: string; label: string; familyId?: string }[];
  rotationFamilyId?: string;
  editable: boolean;
  pending: boolean;
  actions: CropEditorActions;
};

export function RelationshipLists({
  table,
  rows,
  initial,
  targets,
  rotationFamilyId,
  editable,
  pending,
  actions,
}: Props) {
  const { t } = useI18n();
  const groups =
    table === 'companion_rules'
      ? [
          { value: 'companion', label: t('catalogue.suggestedCompanions') },
          { value: 'caution', label: t('catalogue.caution') },
        ]
      : [
          { value: 'favourable_after', label: t('catalogue.favourablePredecessors') },
          { value: 'avoid_after', label: t('catalogue.avoidPredecessors') },
        ];
  const automaticTarget = table === 'rotation_rules' ? automaticFamilyPredecessor(rotationFamilyId) : undefined;
  const showAutomatic = !!automaticTarget && !rows.some((row) => !row.removed && row.values.target === automaticTarget);
  const name = (target: string) => targets.find((item) => item.value === target)?.label ?? t('catalogue.unknownPlant');
  const scope: RelationshipScope = {
    table,
    initial,
    targets,
    rotationFamilyId,
    editable,
    pending,
    name,
    onLink: (target, relationship) => actions.linkRelationship(table, { target, relationship }),
    onRemove: actions.removeRelationship,
  };
  return (
    <div className="space-y-3">
      <div className="grid gap-4 sm:grid-cols-2">
        {groups.map((group) => (
          <RelationshipGroup
            key={group.value}
            scope={scope}
            group={group}
            other={groups.find((item) => item.value !== group.value)!}
            rows={rows}
            automaticTarget={showAutomatic && group.value === 'avoid_after' ? automaticTarget : undefined}
          />
        ))}
      </div>
      {rows.some((row) => row.inherited) && (
        <p className="text-xs text-stone-500 dark:text-stone-400">{t('catalogue.relationshipInheritance')}</p>
      )}
      {automaticTarget && (
        <p className="text-xs text-stone-500 dark:text-stone-400">{t('catalogue.automaticRotationHint')}</p>
      )}
    </div>
  );
}
