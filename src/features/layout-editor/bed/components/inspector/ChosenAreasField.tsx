import { useState } from 'react';

import type { PlanArea } from '@/domain/layout/areaPlan';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { ChosenTogether } from '@/features/layout-editor/bed/hooks/useChosenTogether';
import type { ChoosingTool } from '@/features/layout-editor/bed/utils/bedPanel';
import { changedBy } from '@/features/layout-editor/bed/utils/chosenAreas';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatList } from '@/shared/i18n/lists';
import { CheckboxField } from '@/shared/ui/CheckboxField';
import { faintText } from '@/shared/ui/classNames';
import { Disclosure } from '@/shared/ui/Disclosure';
import { Hint } from '@/shared/ui/Hint';

type Props = {
  areas: readonly PlanArea[];
  together: ChosenTogether;
  /** What the tool makes of an area chosen, in place of what the area has now. */
  chosenNote?: (area: PlanArea) => string;
};

// Why a tool leaves an area out.
const leftOut: Partial<Record<ChoosingTool, TranslationKey>> = {
  turns: 'editor.turnsNotBroadcast',
  clearPlants: 'editor.clearNoPlants',
  clearMulch: 'editor.clearNoMulch',
};

/**
 * The areas to change together. A computer has them chosen on the drawing, so their list starts closed; a
 * phone has the drawing under the form, so it starts open. Each says what grows in it and the mulch it
 * has, bottom to top, or its turns, and one the tool cannot change says why. One whose plants go names only them. With Shift held, a box
 * ticks or clears every one from the last box pressed, or the last area chosen.
 */
export function ChosenAreasField({ areas, together, chosenNote }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const phoneLayout = usePhoneLayout();
  const { ids, choose, tool, entered } = together;
  const changed = (area: PlanArea) => changedBy(tool, area, entered);
  const offered = areas.filter(changed);
  const [pressed, setPressed] = useState<string>();
  const [open, setOpen] = useState(phoneLayout);
  function noteOf(area: PlanArea): string {
    const reason = tool && !changed(area) && leftOut[tool];
    if (reason) return t(tool === 'clearPlants' && area.kind !== 'unplanted' ? 'editor.clearNoSpent' : reason);
    if (chosenNote && ids.includes(area.id)) return chosenNote(area);
    if (tool === 'clearPlants') return '';
    if (tool === 'turns')
      return area.kind === 'rows' && area.succession ? t('editor.turnsNow', { turns: area.succession.turns }) : '';
    const materials = formatList(
      area.mulch.map(({ material }) => display.material(material)),
      locale,
    );
    return materials && `${t('mulch.title')}: ${materials}`;
  }
  function tick(id: string, { checked, nativeEvent }: { checked: boolean; nativeEvent: Event }) {
    const from = areas.findIndex((area) => area.id === (pressed ?? ids.at(-1)));
    const to = areas.findIndex((area) => area.id === id);
    const range = 'shiftKey' in nativeEvent && nativeEvent.shiftKey && from >= 0;
    const pressedAreas = range ? areas.slice(Math.min(from, to), Math.max(from, to) + 1) : [areas[to]];
    const ticked = pressedAreas.filter(changed).map((area) => area.id);
    choose(checked ? [...new Set([...ids, ...ticked])] : ids.filter((item) => !ticked.includes(item)));
    setPressed(id);
  }
  return (
    <div className="space-y-2">
      <CheckboxField
        id="chosen-areas-all"
        label={<span className="font-medium">{t('editor.allAreas')}</span>}
        checked={ids.length === offered.length}
        ref={(box) => {
          if (box) box.indeterminate = ids.length > 0 && ids.length < offered.length;
        }}
        onChange={(event) => choose(event.target.checked ? offered.map(({ id }) => id) : [])}
      />
      <Hint>{t(phoneLayout ? 'editor.chosenAreasHint' : 'editor.chosenAreasDrawingHint')}</Hint>
      <Disclosure
        id="chosen-areas"
        title={t('editor.areasChosen', { count: ids.length })}
        open={open}
        onToggle={(event) => setOpen(event.currentTarget.open)}
      >
        {/* Shift and a click would otherwise select the text between the two. */}
        <div className="select-none">
          {!phoneLayout && <Hint>{t('editor.chosenAreasShiftHint')}</Hint>}
          {areas.map((area, index) => (
            <CheckboxField
              key={area.id}
              checked={ids.includes(area.id)}
              disabled={!changed(area)}
              onChange={({ target, nativeEvent }) => tick(area.id, { checked: target.checked, nativeEvent })}
              label={
                <>
                  {t('editor.areaNumber', { number: index + 1 })} · {display.area(area, t)}
                  {noteOf(area) && <span className={`block ${faintText}`}>{noteOf(area)}</span>}
                </>
              }
            />
          ))}
        </div>
      </Disclosure>
    </div>
  );
}
