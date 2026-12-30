import type { EmptyPlace } from '@/domain/layout/emptyPlaces';
import type { ChosenTogether } from '@/features/layout-editor/bed/hooks/useChosenTogether';
import { chosenPlaces, everyPlace, placesByArea } from '@/features/layout-editor/bed/utils/replanting';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';
import { StatusText } from '@/shared/ui/StatusText';

type Props = {
  /** The empty places of the bed that can be planted again. */
  empty: readonly EmptyPlace[];
  together: ChosenTogether;
  /** Plans a plant at the places chosen, by area. */
  onReplant: (places: ReadonlyMap<string, readonly string[]>) => void;
};

/**
 * Plants empty places again: they are tapped on the drawing, or taken all at once, and the plan
 * then has the planting of those places alone.
 */
export function SharedReplanting({ empty, together, onReplant }: Props) {
  const { t } = useI18n();
  const chosen = chosenPlaces(together.entered.places, empty);
  const areas = placesByArea(chosen);
  const all = everyPlace(chosen, empty);
  function replant() {
    together.toggle('replant');
    onReplant(areas);
  }
  return (
    <div className="space-y-4">
      <Hint>{t('editor.replantHint')}</Hint>
      <StatusText>
        {chosen.length
          ? t('editor.replantChosen', { count: chosen.length, areas: areas.size })
          : t('editor.replantNone', { count: empty.length })}
      </StatusText>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          width="auto"
          disabled={all.length === chosen.length}
          onClick={() => together.enter({ places: all })}
        >
          {t(chosen.length ? 'editor.replantAllInAreas' : 'editor.replantAll')}
        </Button>
        <Button
          variant="secondary"
          width="auto"
          disabled={!chosen.length}
          onClick={() => together.enter({ places: [] })}
        >
          {t('editor.replantClear')}
        </Button>
      </div>
      <Button disabled={!chosen.length} onClick={replant}>
        {t('editor.replantApply', { count: chosen.length })}
      </Button>
      <Hint>{t('editor.replantInPlan')}</Hint>
    </div>
  );
}
