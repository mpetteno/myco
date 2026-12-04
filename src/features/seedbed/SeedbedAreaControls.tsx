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
  const selected = new Set(links.links.map(seedbedLinkKey));
  return <fieldset className="space-y-1">
    <legend className="text-sm font-semibold">{t('seedbed.start')}</legend>
    {[...crops].map(([cropKey, { plant, count }]) => {
      const link = { bedId, areaId: area.id, cropKey };
      const checked = selected.has(seedbedLinkKey(link));
      return <label key={cropKey} className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={checked} disabled={links.disabled || !!editor.validation || editor.dirty || (!count && !checked)}
          onChange={event => links.onChange(link, event.target.checked)} />
        {t('seedbed.areaCropCount', { plant: display.plant(plant), count })}
      </label>;
    })}
  </fieldset>;
}
