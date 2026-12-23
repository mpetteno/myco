import type {
  RelationshipGroupKind,
  RelationshipRow,
  RelationshipListContext,
} from '@/features/catalogue/plants/types/relationshipListContext';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { inTextOrder } from '@/shared/i18n/textOrder';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';

import { RelationshipEntry } from './RelationshipEntry';

type Props = {
  context: RelationshipListContext;
  group: RelationshipGroupKind;
  other: RelationshipGroupKind;
  rows: readonly RelationshipRow[];
  /** The family linked automatically to this list, when it shows here. */
  automaticTarget?: string;
};

export function RelationshipGroup({ context, group, other, rows, automaticTarget }: Props) {
  const { t, locale } = useI18n();
  const { table, linkChoices, editable, pending, name } = context;
  const selected = inTextOrder(
    rows.filter((row) => !row.removed && row.values.relationship === group.value),
    (row) => name(row.values.target),
    locale,
  );
  const removed = rows.filter((row) => row.removed && row.values.relationship === group.value);
  const automaticInGroup = automaticTarget !== undefined;
  const choices = linkChoices.filter(
    (target) => !selected.some((row) => row.values.target === target.value) && target.value !== automaticTarget,
  );
  const groupId = `${table}-${group.value}`;
  return (
    <div
      role="group"
      aria-labelledby={`${groupId}-heading`}
      className="min-w-0 space-y-3 rounded-lg border border-stone-200 p-3 dark:border-stone-700"
    >
      <h5 id={`${groupId}-heading`} className="flex items-center justify-between gap-2 text-sm font-semibold">
        <span>{group.label}</span>
        <span className="text-xs font-normal text-stone-600 dark:text-stone-400">
          {selected.length + Number(automaticInGroup)}
        </span>
      </h5>
      {selected.length || automaticInGroup ? (
        <ul className="space-y-2">
          {automaticInGroup && (
            <li className="min-w-0 space-y-1 rounded-lg bg-stone-50 px-3 py-2 text-sm dark:bg-stone-950">
              <span className="block break-words">{name(automaticTarget)}</span>
              <span className="block text-xs text-stone-600 dark:text-stone-400">{t('catalogue.automatic')}</span>
            </li>
          )}
          {selected.map((row) => (
            <RelationshipEntry key={row.key} context={context} row={row} other={other} />
          ))}
        </ul>
      ) : (
        <Hint size="sm">{t('catalogue.noLinkedPlants')}</Hint>
      )}
      {removed.length > 0 && (
        <ul className="space-y-1">
          {removed.map((row) => (
            <li
              key={row.key}
              className="flex items-center justify-between gap-2 text-sm text-stone-600 dark:text-stone-400"
            >
              <span className="break-words line-through">{name(row.values.target)}</span>
              <Button
                type="button"
                variant="link"
                disabled={pending}
                aria-label={t('catalogue.undoRemoval', { name: name(row.values.target) })}
                onClick={() => context.onLink(row.values.target, group.value)}
              >
                {t('catalogue.undo')}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {editable && (
        <SelectField
          id={`${groupId}-add`}
          label={t('catalogue.addToRelationship', { list: group.label })}
          value=""
          disabled={pending || !choices.length}
          onChange={(event) => {
            if (event.target.value) context.onLink(event.target.value, group.value);
          }}
        >
          <option value="">{t('catalogue.chooseLinkedPlant')}</option>
          {choices.map((target) => (
            <option key={target.value} value={target.value}>
              {target.label}
            </option>
          ))}
        </SelectField>
      )}
    </div>
  );
}
