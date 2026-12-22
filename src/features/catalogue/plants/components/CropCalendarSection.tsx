import type { CropEditorActions, CropEditorView } from '@/features/catalogue/plants/types/cropEditorScope';
import type { EditorRow } from '@/features/catalogue/plants/utils/cropEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { CalendarEntryEditor } from './CalendarEntryEditor';
import { CropEditorSection } from './CropEditorSection';

type Props = {
  editor: CropEditorView;
  /** The draft's calendar activities. */
  rows: readonly EditorRow[];
  actions: CropEditorActions;
};

export function CropCalendarSection({ editor, rows, actions }: Props) {
  const { t } = useI18n();
  const { admin, locked } = editor;
  return (
    <CropEditorSection id="crop-calendar-heading" title={t('catalogue.label.growing_calendar')}>
      <div className="space-y-4">
        {rows.map((row, index) =>
          row.removed ? (
            <div key={row.key} className="flex items-center justify-between text-sm">
              <span>{t('catalogue.willRemove')}</span>
              <Button
                type="button"
                variant="link"
                disabled={locked}
                onClick={() => actions.changeRow(row.key, { removed: false })}
              >
                {t('catalogue.undo')}
              </Button>
            </div>
          ) : (
            <CalendarEntryEditor
              key={row.key}
              row={row}
              label={`${t('catalogue.label.activity')} ${index + 1}`}
              editor={editor}
              actions={actions}
            />
          ),
        )}
        {!rows.length && <p className="text-sm text-stone-500">{t('catalogue.noEntries')}</p>}
        {admin && (
          <Button type="button" variant="secondary" disabled={locked} onClick={actions.addCalendarActivity}>
            {t('catalogue.addCalendarActivity')}
          </Button>
        )}
      </div>
    </CropEditorSection>
  );
}
