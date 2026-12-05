import { createContext, useContext } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import type { useBedEditor } from '../bed-editor/useBedEditor';
import { seedbedAreaCrops, seedbedLinkKey } from './seedbed';
import type { SeedbedLink } from './seedbed';

export const SeedbedLinksContext = createContext<{
  links: SeedbedLink[];
  disabled: boolean;
  onChange: (link: SeedbedLink, enabled: boolean) => void;
} | null>(null);

export function SeedbedAreaControls({ bedId, editor }: { bedId: string; editor: ReturnType<typeof useBedEditor> }) {
  const links = useContext(SeedbedLinksContext);
  const { t } = useI18n();
  const display = useCatalogueText();
  const area = editor.draft.selected;
  if (!links || area?.kind !== 'rows') return null;
  const index = editor.rows.areas.findIndex(row => row.id === area.id);
  const crops = seedbedAreaCrops(editor.rows, editor.preview, index);
  if (!crops.size) return null;
  const selected = new Map(links.links.map(link => [seedbedLinkKey(link), link]));
  return <fieldset className="space-y-1">
    <legend className="text-sm font-semibold">{t('seedbed.start')}</legend>
    {[...crops].map(([cropKey, { plant, count }]) => {
      const link = { bedId, areaId: area.id, cropKey };
      const current = selected.get(seedbedLinkKey(link));
      const checked = !!current && !current.transplantOnly;
      return <label key={cropKey} className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={checked} disabled={links.disabled || !!editor.validation || editor.dirty || (!count && !checked)}
          onChange={event => links.onChange(link, event.target.checked)} />
        <span>{t('seedbed.areaCropCount', { plant: display.plant(plant), count })}
          {current?.transplantOnly && <span className="block text-xs text-stone-600 dark:text-stone-400">{t('seedbed.transplantOnly')}</span>}
        </span>
      </label>;
    })}
  </fieldset>;
}
