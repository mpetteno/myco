import { automaticFamilyPredecessor } from '@/domain/catalogue/rotationRules';
import type { RelationshipScope } from '@/features/catalogue/plants/types/relationshipScope';
import { linkCropRelationship, removeCropRelationship } from '@/features/catalogue/plants/utils/cropEditor';
import type { CropDraft, RelationshipTable } from '@/features/catalogue/plants/utils/cropEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { RelationshipGroup } from './RelationshipGroup';

type Props = {
  table: RelationshipTable;
  draft: CropDraft;
  initial: CropDraft;
  targets: readonly { value: string; label: string; familyId?: string }[];
  rotationFamilyId?: string;
  editable: boolean;
  pending: boolean;
  onChange: (draft: CropDraft) => void;
};

export function RelationshipLists({
  table,
  draft,
  initial,
  targets,
  rotationFamilyId,
  editable,
  pending,
  onChange,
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
  const rows = draft.rows.filter((row) => row.table === table);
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
    onLink: (target, relationship) => onChange(linkCropRelationship(draft, initial, table, { target, relationship })),
    onRemove: (key) => onChange(removeCropRelationship(draft, initial, key)),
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
