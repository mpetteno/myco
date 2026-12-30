import type { CropEditorActions, CropEditorView } from '@/features/catalogue/plants/types/cropEditorView';
import { calendarSummary } from '@/features/catalogue/plants/utils/blockSummaries';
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
  const { locked } = view;
  return (
    <CropEditorSection
      id="crop-calendar-heading"
      title={t('catalogue.label.growing_calendar')}
      summary={calendarSummary(rows, t)}
    >
      <div className="space-y-4">
        {rows.map((row, index) => {
          const name = t('catalogue.activityNumber', { number: index + 1 });
          return row.removed ? (
            <div key={row.key} className="flex items-center justify-between gap-2 text-sm">
              <span>{t('catalogue.willRemove', { name })}</span>
              <Button
                type="button"
                variant="link"
                disabled={locked}
                aria-label={t('catalogue.undoRemoval', { name })}
                onClick={() => actions.changeRow(row.key, { removed: false })}
              >
                {t('catalogue.undo')}
              </Button>
            </div>
          ) : (
            <CalendarEntryEditor key={row.key} row={row} label={name} view={view} actions={actions} />
          );
        })}
        {!rows.length && <Hint size="sm">{t('catalogue.noEntries')}</Hint>}
        <Button type="button" variant="secondary" disabled={locked} onClick={actions.addCalendarActivity}>
          {t('catalogue.addCalendarActivity')}
        </Button>
      </div>
    </CropEditorSection>
  );
}
