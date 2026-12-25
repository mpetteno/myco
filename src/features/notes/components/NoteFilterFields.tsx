import { noteCategories, noteCategoryLabels, noteTargetKindLabels, noteTargetKinds } from '@/domain/notes/notes';
import type { NoteTarget } from '@/domain/notes/notes';
import type { NoteFilterState } from '@/features/notes/hooks/useNoteFilters';
import type { CategoryFilter } from '@/features/notes/types/gardenNotes';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { SelectField } from '@/shared/ui/SelectField';

import { NoteLocationField } from './NoteLocationField';

// What the two filter selects offer: every value first, then each one.
const targetKindFilters = ['', ...noteTargetKinds] as const;
const categoryFilters = ['', 'uncategorized', ...noteCategories] as const satisfies readonly CategoryFilter[];

type Props = {
  filters: NoteFilterState;
  targets: readonly NoteTarget[];
  /** The screen shows one place's notes, so the place cannot be chosen. */
  fixedTarget: boolean;
  onRefresh: () => void;
};

/** The place, kind of place and category the notes list is narrowed to. */
export function NoteFilterFields({ filters, targets, fixedTarget, onRefresh }: Props) {
  const { t } = useI18n();
  const phoneLayout = usePhoneLayout();
  const { fields, update } = filters;

  return (
    <div
      className={
        phoneLayout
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
            values={targetKindFilters}
            onChoose={(kind) => update({ location: undefined, kind })}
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
        values={categoryFilters}
        onChoose={(category) => update({ category })}
      >
        <option value="">{t('notes.allCategories')}</option>
        <option value="uncategorized">{t('notes.uncategorized')}</option>
        {noteCategories.map((value) => (
          <option key={value} value={value}>
            {t(noteCategoryLabels[value])}
          </option>
        ))}
      </SelectField>
      {!phoneLayout && (
        <div className="sm:self-end">
          <Button type="button" variant="secondary" onClick={onRefresh}>
            {t('notes.refresh')}
          </Button>
        </div>
      )}
    </div>
  );
}
