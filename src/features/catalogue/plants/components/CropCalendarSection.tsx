import type { CropDraftEdits, CropEditorView } from '@/features/catalogue/plants/types/cropEditorScope';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { CalendarEntryEditor } from './CalendarEntryEditor';
import { CropEditorSection } from './CropEditorSection';

type Props = {
  editor: CropEditorView;
  edits: CropDraftEdits;
};

export function CropCalendarSection({ editor, edits }: Props) {
  const { t } = useI18n();
  const { draft, data, admin, locked } = editor;
  return (
    <CropEditorSection id="crop-calendar-heading" title={t('catalogue.label.growing_calendar')}>
      <div className="space-y-4">
        {draft.rows
          .filter((row) => row.table === 'plant_calendar_entries')
          .map((row, index) =>
            row.removed ? (
              <div key={row.key} className="flex items-center justify-between text-sm">
                <span>{t('catalogue.willRemove')}</span>
                <button
                  type="button"
                  disabled={locked}
                  className="min-h-10 cursor-pointer underline"
                  onClick={() => edits.changeRow(row.key, { removed: false })}
                >
                  {t('catalogue.undo')}
                </button>
              </div>
            ) : (
              <CalendarEntryEditor
                key={row.key}
                row={row}
                label={`${t('catalogue.label.activity')} ${index + 1}`}
                editor={editor}
                edits={edits}
              />
            ),
          )}
        {!draft.rows.some((row) => row.table === 'plant_calendar_entries') && (
          <p className="text-sm text-stone-500">{t('catalogue.noEntries')}</p>
        )}
        {admin && (
          <Button
            type="button"
            variant="secondary"
            disabled={locked}
            onClick={() => edits.addCalendarActivity(data.calendar_profiles[0]?.id ?? '')}
          >
            {t('catalogue.addCalendarActivity')}
          </Button>
        )}
      </div>
    </CropEditorSection>
  );
}
