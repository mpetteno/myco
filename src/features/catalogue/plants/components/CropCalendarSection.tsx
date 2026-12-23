import type { CropEditorActions, CropEditorView } from '@/features/catalogue/plants/types/cropEditorView';
import type { EditorRow } from '@/features/catalogue/plants/utils/cropEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';

import { CalendarEntryEditor } from './CalendarEntryEditor';
import { CropEditorSection } from './CropEditorSection';

type Props = {
  view: CropEditorView;
  /** The draft's calendar activities. */
  rows: readonly EditorRow[];
  actions: CropEditorActions;
};

export function CropCalendarSection({ view, rows, actions }: Props) {
  const { t } = useI18n();
  const { admin, locked } = view;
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
              view={view}
              actions={actions}
            />
          ),
        )}
        {!rows.length && <Hint size="sm">{t('catalogue.noEntries')}</Hint>}
        {admin && (
          <Button type="button" variant="secondary" disabled={locked} onClick={actions.addCalendarActivity}>
            {t('catalogue.addCalendarActivity')}
          </Button>
        )}
      </div>
    </CropEditorSection>
  );
}
