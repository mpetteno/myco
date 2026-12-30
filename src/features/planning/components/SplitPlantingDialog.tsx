import { useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { withAreaNumbers } from '@/domain/activities/areaMark';
import { dividedTurns } from '@/domain/activities/splitPlanting';
import { successionProblems } from '@/domain/layout/planFieldProblems';
import { DEFAULT_SUCCESSION_TURNS, turnShares } from '@/domain/layout/succession';
import type { Succession } from '@/domain/layout/succession';
import { SuccessionNumbers } from '@/features/catalogue/plants/components/SuccessionNumbers';
import { useCatalogueTurns } from '@/features/catalogue/plants/hooks/useCatalogueTurns';
import type { SplitPlantingPart } from '@/features/planning/types/draftPlanScreen';
import { errorText } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { sameData } from '@/shared/types/sameData';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { focusFirstInvalid } from '@/shared/ui/focusFirstInvalid';
import { Hint } from '@/shared/ui/Hint';
import { Sheet } from '@/shared/ui/Sheet';
import { formatDay } from '@/shared/units/days';

import { TransplantPositionPicker } from './work/TransplantPositionPicker';

/** Asks in how many turns a completed planting was really done, and shows the plants that stay done. */
export function SplitPlantingDialog({ activity, target, onClose, onConfirm }: SplitPlantingPart) {
  const { t, locale } = useI18n();
  const { area } = target;
  const catalogue = useCatalogueTurns(true)(area);
  const [typed, setTyped] = useState<Partial<Succession>>(area.succession ?? {});
  const numbers = useRef<HTMLFieldSetElement>(null);
  const succession = { ...typed, turns: typed.turns ?? catalogue?.turns ?? DEFAULT_SUCCESSION_TURNS };
  const valid = !successionProblems(succession).length;
  const turns = valid ? dividedTurns(target, succession) : [];
  const save = useSave({ name: 'split-planting-dialog', save: onConfirm });
  const form = useFormLeave({
    dirty: !sameData(typed, area.succession ?? {}) || save.pending,
    pending: save.pending,
    submit,
    discard: onClose,
  });

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!valid) {
      save.clear();
      focusFirstInvalid(numbers.current);
      return false;
    }
    return (await save.run(succession)).status === 'saved';
  }

  return (
    <Sheet title={t('planning.divide')} dismissible={!save.pending} onClose={onClose} full>
      <div className="space-y-4">
        <p className="font-medium break-words">
          {withAreaNumbers(activity.title, activity.areaNumbers)} ·{' '}
          {formatDay(activity.completedDate ?? activity.plannedDate, locale)}
        </p>
        <p className="text-sm">{t('planning.divideHelp')}</p>
        {/* Above the form, not in it: the button among them that turns the turns has no type, and would submit it. */}
        <fieldset ref={numbers} disabled={save.pending} className="space-y-4">
          <SuccessionNumbers succession={typed} catalogue={catalogue} onChange={setTyped} />
        </fieldset>
        <form ref={form} noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
          {turns.length > 0 && (
            <>
              <p className="text-sm">
                {t('editor.successionPlants', turnShares(target.points, { ...area, succession }))}
              </p>
              <TransplantPositionPicker layout={target} selected={turns[0]} heading={t('planning.firstTurn')} />
            </>
          )}
          <Hint>{t('planning.divideKept')}</Hint>
          {save.failure && <ErrorText role="alert">{errorText(save.failure, t)}</ErrorText>}
          <div data-phone-form-actions className="grid gap-2 sm:grid-cols-2">
            <Button type="submit" busy={save.pending} busyLabel={t('common.saving')}>
              {t('planning.divide')}
            </Button>
            <Button type="button" variant="secondary" disabled={save.pending} onClick={onClose}>
              {t('common.cancel')}
            </Button>
          </div>
        </form>
      </div>
    </Sheet>
  );
}
