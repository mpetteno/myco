import { MAX_MONTH_WINDOWS } from '@/domain/catalogue/calendarMonths';
import { referenceSections } from '@/domain/catalogue/referenceTables';
import { MonthField } from '@/features/catalogue/components/MonthField';
import type { CropEditorActions, CropEditorView } from '@/features/catalogue/plants/types/cropEditorView';
import type { EditorRow } from '@/features/catalogue/plants/utils/cropEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { dangerText, fieldGroup } from '@/shared/ui/classNames';
import { IconButton } from '@/shared/ui/IconButton';

import { CropField } from './CropField';
import { EditorRowHeader } from './EditorRowHeader';

type Props = {
  row: EditorRow;
  label: string;
  view: CropEditorView;
  actions: CropEditorActions;
};

export function CalendarEntryEditor({ row, label, view, actions }: Props) {
  const { t } = useI18n();
  const { admin, locked, initialDraft } = view;
  return (
    <div className={fieldGroup}>
      <EditorRowHeader
        row={row}
        label={label}
        initialDraft={initialDraft}
        removable={admin && !row.inherited}
        disabled={locked}
        onRemove={() => actions.removeRow(row.key)}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        {referenceSections.plant_calendar_entries.fields
          .filter((field) => !['crop_id', 'cultivar_id'].includes(field.key))
          .map((field) => (
            <CropField
              key={field.key}
              field={field}
              values={row.values}
              onChange={(key, value) => actions.changeRowValue(row.key, key, value)}
              rowKey={row.key}
              view={view}
            />
          ))}
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">{t('catalogue.monthWindows')}</p>
        {row.windows.map((window, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- the rows have no identity and every field is controlled; by position, the focus stays on the same control when a row is removed
          <div key={index} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
            {(['start_month', 'end_month'] as const).map((key) => (
              <MonthField
                key={key}
                id={`${row.key}-window-${index}-${key}`}
                label={t(key === 'start_month' ? 'catalogue.startMonth' : 'catalogue.endMonth')}
                required
                value={window[key]}
                disabled={!admin || locked}
                onChange={(e) =>
                  actions.changeRow(row.key, {
                    windows: row.windows.map((item, other) =>
                      other === index ? { ...item, [key]: Number(e.target.value) } : item,
                    ),
                  })
                }
              />
            ))}
            {admin && (
              <IconButton
                label={t('catalogue.removeWindow')}
                disabled={locked}
                onClick={() =>
                  actions.changeRow(row.key, { windows: row.windows.filter((_, other) => other !== index) })
                }
              >
                <span className={dangerText}>×</span>
              </IconButton>
            )}
          </div>
        ))}
        {admin && (
          <Button
            type="button"
            variant="link"
            className="text-green-800 dark:text-green-400"
            disabled={locked || row.windows.length >= MAX_MONTH_WINDOWS}
            onClick={() => actions.changeRow(row.key, { windows: [...row.windows, { start_month: 1, end_month: 1 }] })}
          >
            + {t('catalogue.addWindow')}
          </Button>
        )}
      </div>
    </div>
  );
}
