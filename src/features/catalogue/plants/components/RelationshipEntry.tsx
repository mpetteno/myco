import { CatalogueLanguageButton } from '@/features/catalogue/localization/components/CatalogueLanguageButton';
import type {
  RelationshipGroupKind,
  RelationshipRow,
  RelationshipScope,
} from '@/features/catalogue/plants/types/relationshipScope';
import { useI18n } from '@/shared/i18n/I18nProvider';

type Props = {
  scope: RelationshipScope;
  row: RelationshipRow;
  other: RelationshipGroupKind;
};

export function RelationshipEntry({ scope, row, other }: Props) {
  const { t } = useI18n();
  const { table, initial, targets, rotationFamilyId, editable, pending, name } = scope;
  const before = initial.rows.find((item) => item.key === row.key);
  const overridden = row.inherited && row.values.relationship !== before?.values.relationship;
  const exception =
    table === 'rotation_rules' &&
    row.values.relationship === 'favourable_after' &&
    !!rotationFamilyId &&
    targets.find((target) => target.value === row.values.target)?.familyId === rotationFamilyId;
  return (
    <li className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg bg-stone-50 px-3 py-2 text-sm dark:bg-stone-950">
      <span className="min-w-0 flex-1 break-words">
        {name(row.values.target)}
        {exception && (
          <span className="mt-1 block text-xs text-stone-500 dark:text-stone-400">
            {t('catalogue.rotationException')}
          </span>
        )}
        {row.inherited && (
          <span className="mt-1 block text-xs text-stone-500 dark:text-stone-400">
            {t(overridden ? 'catalogue.unsavedOverride' : 'catalogue.inherited')}
          </span>
        )}
      </span>
      <CatalogueLanguageButton
        entity={table}
        current={row.original ?? row.source}
        field="notes"
        label={`${t('translation.reason')} · ${name(row.values.target)}`}
        sourceValue={String(row.values.notes ?? '')}
        disabled={pending}
        readOnly={!editable || row.inherited}
      />
      {editable && (
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            disabled={pending}
            aria-label={t('catalogue.moveRelationship', { name: name(row.values.target), list: other.label })}
            title={t('catalogue.moveRelationship', { name: name(row.values.target), list: other.label })}
            className="min-h-10 min-w-10 cursor-pointer rounded-md text-stone-600 hover:bg-stone-100 disabled:opacity-50 dark:text-stone-300 dark:hover:bg-stone-800"
            onClick={() => scope.onLink(row.values.target, other.value)}
          >
            ⇄
          </button>
          {(!row.inherited || overridden) && (
            <button
              type="button"
              disabled={pending}
              aria-label={t('catalogue.removeNamed', { name: name(row.values.target) })}
              className="min-h-10 min-w-10 cursor-pointer rounded-md text-red-700 hover:bg-stone-100 disabled:opacity-50 dark:text-red-400 dark:hover:bg-stone-800"
              onClick={() => scope.onRemove(row.key)}
            >
              ×
            </button>
          )}
        </div>
      )}
    </li>
  );
}
