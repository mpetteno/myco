import type { ReactNode } from 'react';

import type { PlanArea } from '@/domain/layout/areaPlan';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';

type Props = {
  areas: readonly PlanArea[];
  selectedId: string | undefined;
  open: boolean;
  onToggle: () => void;
  onSelect: (id: string | null) => void;
  children: ReactNode;
};

export function RecordedAreaAside({ areas, selectedId, open, onToggle, onSelect, children }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  return (
    <aside
      aria-label={t('workspace.areaDetails')}
      className="flex max-h-[45%] min-h-0 shrink-0 flex-col border-t border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="min-h-11 shrink-0 cursor-pointer px-3 text-left text-sm font-semibold focus-visible:outline-2 focus-visible:outline-green-600"
      >
        {t('workspace.areaDetails')}
      </button>
      {open && (
        <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain p-3">
          {areas.length > 0 ? (
            <SelectField
              id="recorded-bed-area"
              label={t('workspace.area')}
              value={selectedId ?? ''}
              onChange={(event) => onSelect(event.target.value || null)}
            >
              <option value="">{t('editor.selectArea')}</option>
              {areas.map((item, index) => (
                <option key={item.id} value={item.id}>
                  {t('editor.areaNumber', { number: index + 1 })} ·{' '}
                  {item.kind === 'unplanted' && item.name ? item.name : display.area(item, t)}
                </option>
              ))}
            </SelectField>
          ) : (
            <p className="text-sm">{t('editor.noAreas')}</p>
          )}
          {children}
        </div>
      )}
    </aside>
  );
}
