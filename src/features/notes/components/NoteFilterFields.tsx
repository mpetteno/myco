import { noteCategories, noteCategoryLabels, noteTargetKindLabels, noteTargetKinds } from '@/domain/notes/noteModel';
import type { NoteTarget, NoteTargetKind } from '@/domain/notes/noteModel';
import type { NoteFilterState } from '@/features/notes/hooks/useNoteFilters';
import type { CategoryFilter } from '@/features/notes/types/gardenNotes';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { SelectField } from '@/shared/ui/SelectField';

import { NoteLocationField } from './NoteLocationField';

type Props = {
  filters: NoteFilterState;
  targets: readonly NoteTarget[];
  /** The screen shows one place's notes, so the place cannot be chosen. */
  fixedTarget: boolean;
  phone: boolean | undefined;
  onRefresh: () => void;
};

/** The place, kind of place and category the notes list is narrowed to. */
export function NoteFilterFields({ filters, targets, fixedTarget, phone, onRefresh }: Props) {
  const { t } = useI18n();
  const { fields, update } = filters;

  return (
    <div
      className={
        phone
          ? 'grid gap-4'
          : 'grid items-start gap-3 rounded-xl border border-stone-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-stone-700 dark:bg-stone-900'
      }
    >
      {!fixedTarget && (
        <>
          <NoteLocationField
            id="notes-location-filter"
            targets={targets}
            value={fields.location}
            allowAll
            onChange={(value) => update({ location: value, kind: '' })}
          />
          <SelectField
            id="notes-target-filter"
            label={t('notes.targetType')}
            value={fields.kind}
            onChange={(event) => update({ location: undefined, kind: event.target.value as NoteTargetKind | '' })}
          >
            <option value="">{t('notes.allTargetTypes')}</option>
            {noteTargetKinds.map((value) => (
              <option key={value} value={value}>
                {t(noteTargetKindLabels[value])}
              </option>
            ))}
          </SelectField>
        </>
      )}
      <SelectField
        id="notes-category-filter"
        label={t('notes.category')}
        value={fields.category}
        onChange={(event) => update({ category: event.target.value as CategoryFilter })}
      >
        <option value="">{t('notes.allCategories')}</option>
        <option value="uncategorized">{t('notes.uncategorized')}</option>
        {noteCategories.map((value) => (
          <option key={value} value={value}>
            {t(noteCategoryLabels[value])}
          </option>
        ))}
      </SelectField>
      {!phone && (
        <div className="sm:self-end">
          <Button type="button" variant="secondary" onClick={onRefresh}>
            {t('notes.refresh')}
          </Button>
        </div>
      )}
    </div>
  );
}
