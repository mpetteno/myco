import { areaNumberList } from '@/domain/layout/areaOrder';
import type { PatternRowArea, PlanArea } from '@/domain/layout/areaPlan';
import { successionProblems } from '@/domain/layout/planFieldProblems';
import type { PatternPoint } from '@/domain/layout/planPreviewRows';
import { turnShares } from '@/domain/layout/succession';
import type { Succession } from '@/domain/layout/succession';
import { SuccessionNumbers } from '@/features/catalogue/plants/components/SuccessionNumbers';
import type { ChosenTogether } from '@/features/layout-editor/bed/hooks/useChosenTogether';
import { useEnteredTurns } from '@/features/layout-editor/bed/hooks/useEnteredTurns';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';

import { ChosenAreasField } from './ChosenAreasField';

type Props = {
  areas: readonly PlanArea[];
  /** The plants the bed's drawing shows. */
  points: readonly PatternPoint[];
  together: ChosenTogether;
  /** Plants each area in its turns, or, without any, all at once. */
  onStagger: (turns: ReadonlyMap<string, Succession | undefined>) => void;
};

const nothingEntered: Partial<Succession> = {};

/** Plants several areas in turns, each by itself: which areas, how many turns, how far apart and which way. */
export function SharedTurns({ areas, points, together, onStagger }: Props) {
  const { t, locale } = useI18n();
  const { turnsOf, catalogueOf } = useEnteredTurns(together);
  const entered = together.entered.turns ?? nothingEntered;
  const chosen = areas.filter((area) => area.kind === 'rows').filter(({ id }) => together.ids.includes(id));
  const inTurns = chosen.filter((area) => area.succession);
  const unchanged = chosen.length > 0 && chosen.every((area) => sameTurns(area.succession, turnsOf(area)));
  const wrong = successionProblems(entered).length > 0;
  // What an empty field stands for, when it is the same in every area chosen.
  const shared = {
    turns: onlyOne(chosen.map((area) => turnsOf(area).turns)),
    days: onlyOne(chosen.map((area) => catalogueOf(area)?.days ?? null)),
  };
  const daysUnknown = chosen.filter((area) => entered.intervalDays === undefined && catalogueOf(area)?.days === null);
  function stagger(changed: readonly PatternRowArea[], next: (area: PatternRowArea) => Succession | undefined) {
    together.toggle('turns');
    onStagger(new Map(changed.map((area) => [area.id, next(area)])));
  }
  function plantsText(area: PlanArea): string {
    if (area.kind !== 'rows' || wrong) return '';
    const succession = turnsOf(area);
    const days = succession.intervalDays ?? catalogueOf(area)?.days;
    const plantsShared = t('editor.successionPlants', turnShares(points, { ...area, succession }));
    return days ? `${plantsShared} · ${t('editor.turnsEvery', { days })}` : plantsShared;
  }
  return (
    <div className="space-y-4">
      <ChosenAreasField areas={areas} together={together} chosenNote={plantsText} />
      <div className="space-y-2">
        <SuccessionNumbers succession={entered} catalogue={shared} onChange={(turns) => together.enter({ turns })} />
        <Hint>{t('editor.turnsHint')}</Hint>
      </div>
      {daysUnknown.length > 0 && (
        <Hint>
          {t('editor.turnsDaysUnknown', {
            numbers: areaNumberList(
              daysUnknown.map((area) => areas.indexOf(area) + 1),
              locale,
            ),
          })}
        </Hint>
      )}
      {unchanged && <Hint>{t('editor.turnsUnchanged')}</Hint>}
      <Button disabled={!chosen.length || wrong || unchanged} onClick={() => stagger(chosen, turnsOf)}>
        {t('editor.applyToAreas', { count: chosen.length })}
      </Button>
      {inTurns.length > 0 && (
        <Button variant="secondary" onClick={() => stagger(inTurns, () => undefined)}>
          {t('editor.turnsRemove', { count: inTurns.length })}
        </Button>
      )}
    </div>
  );
}

const sameTurns = (a: Succession | undefined, b: Succession): boolean =>
  a?.turns === b.turns && a.intervalDays === b.intervalDays && a.turned === b.turned;

// The number all the areas share, or null.
const onlyOne = (values: readonly (number | null)[]): number | null => (new Set(values).size === 1 ? values[0] : null);
