import { MAX_MONTH_WINDOWS } from '@/domain/catalogue/calendarMonths';
import { referenceSections } from '@/domain/catalogue/referenceModel';
import type { CropEditorActions, CropEditorView } from '@/features/catalogue/plants/types/cropEditorScope';
import type { EditorRow } from '@/features/catalogue/plants/utils/cropEditor';
import { MonthField } from '@/features/catalogue/reference/components/MonthField';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { dangerText, fieldGroup } from '@/shared/ui/classNames';
import { IconButton } from '@/shared/ui/IconButton';

import { CropField } from './CropField';
import { EditorRowHeader } from './EditorRowHeader';

type Props = {
  row: EditorRow;
  label: string;
  editor: CropEditorView;
  actions: CropEditorActions;
};

export function CalendarEntryEditor({ row, label, editor, actions }: Props) {
  const { t } = useI18n();
  const { admin, locked, initial } = editor;
  return (
    <div className={fieldGroup}>
      <EditorRowHeader
        row={row}
        label={label}
        initial={initial}
        removable={admin && !row.inherited}
        disabled={locked}
        onRemove={() => actions.removeRow(row.key)}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        {referenceSections.plant_calendar_entries.fields
          .filter((spec) => !['crop_id', 'cultivar_id'].includes(spec.key))
          .map((spec) => (
            <CropField
              key={spec.key}
              spec={spec}
              values={row.values}
              onChange={(key, value) => actions.changeRowValue(row.key, key, value)}
              prefix={row.key}
              editor={editor}
            />
          ))}
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">{t('catalogue.monthWindows')}</p>
        {row.windows.map((window, i) => (
          // oxlint-disable-next-line react/no-array-index-key -- the rows have no identity and every field is controlled; by position, the focus stays on the same control when a row is removed
          <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
            {(['start_month', 'end_month'] as const).map((key) => (
              <MonthField
                key={key}
                id={`${row.key}-window-${i}-${key}`}
                label={t(key === 'start_month' ? 'catalogue.startMonth' : 'catalogue.endMonth')}
                required
                value={window[key]}
                disabled={!admin || locked}
                onChange={(e) =>
                  actions.changeRow(row.key, {
                    windows: row.windows.map((item, j) =>
                      j === i ? { ...item, [key]: Number(e.target.value) } : item,
                    ),
                  })
                }
              />
            ))}
            {admin && (
              <IconButton
                label={t('catalogue.removeWindow')}
                disabled={locked}
                onClick={() => actions.changeRow(row.key, { windows: row.windows.filter((_, j) => j !== i) })}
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
