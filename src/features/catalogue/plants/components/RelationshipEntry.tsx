import { CatalogueLanguageButton } from '@/features/catalogue/localization/components/CatalogueLanguageButton';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type {
  RelationshipGroupKind,
  RelationshipRow,
  RelationshipListContext,
} from '@/features/catalogue/plants/types/relationshipListContext';
import { formText, rowStatus } from '@/features/catalogue/plants/utils/cropEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { dangerText, subduedText } from '@/shared/ui/classNames';
import { IconButton } from '@/shared/ui/IconButton';

type Props = {
  context: RelationshipListContext;
  row: RelationshipRow;
  other: RelationshipGroupKind;
};

export function RelationshipEntry({ context, row, other }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const { table, initialDraft, linkChoices, rotationFamilyId, editable, pending, name } = context;
  const overridden = rowStatus(row, initialDraft) === 'overridden';
  const exception =
    table === 'rotation_rules' &&
    row.values.relationship === 'favourable_after' &&
    !!rotationFamilyId &&
    linkChoices.find((target) => target.value === row.values.target)?.familyId === rotationFamilyId;
  const saved = row.original ?? row.source;
  const reason = saved ? display.field(table, { id: saved.id }, 'notes', formText(saved.notes)) : '';
  return (
    <li className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg bg-stone-50 px-3 py-2 text-sm dark:bg-stone-950">
      <span className="min-w-0 flex-1 break-words">
        {name(row.values.target)}
        {!editable && reason && <span className={`mt-1 block whitespace-pre-wrap ${subduedText}`}>{reason}</span>}
        {exception && (
          <span className="mt-1 block text-xs text-stone-600 dark:text-stone-400">
            {t('catalogue.rotationException')}
          </span>
        )}
        {row.inherited && (
          <span className="mt-1 block text-xs text-stone-600 dark:text-stone-400">
            {t(overridden ? 'catalogue.unsavedOverride' : 'catalogue.inherited')}
          </span>
        )}
      </span>
      {editable && (
        <div className="flex shrink-0 items-center gap-1">
          <CatalogueLanguageButton
            entity={table}
            current={saved}
            field="notes"
            label={`${t('catalogue.relationshipReason')} · ${name(row.values.target)}`}
            sourceValue={row.values.notes ?? ''}
            disabled={pending}
            readOnly={row.inherited}
          />
          <IconButton
            label={t('catalogue.moveRelationship', { name: name(row.values.target), list: other.label })}
            disabled={pending}
            onClick={() => context.onLink(row.values.target, other.value)}
          >
            <span className={subduedText}>⇄</span>
          </IconButton>
          {(!row.inherited || overridden) && (
            <IconButton
              label={t('catalogue.removeNamed', { name: name(row.values.target) })}
              disabled={pending}
              onClick={() => context.onRemove(row.key)}
            >
              <span className={dangerText}>×</span>
            </IconButton>
          )}
        </div>
      )}
    </li>
  );
}
