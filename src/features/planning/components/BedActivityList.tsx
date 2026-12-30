import { useRef } from 'react';
import type { ReactNode } from 'react';

import { clearsLeavingArea } from '@/domain/activities/activityOrder';
import type { ActivityProposal } from '@/domain/activities/activityProposals';
import type { PlanItemStatus } from '@/domain/activities/draftActivities';
import { GroupFrame } from '@/features/planning/hooks/useGroupWide';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { DraftActivityDisclosure } from './DraftActivityDisclosure';

/**
 * The cards of a bed's work, in the order given. What the areas that go still hold is cleared before
 * the ground is prepared, so those clearings and the layout work of the bed are the steps of one
 * card, named as the layout work: a card each, with its own day, the ground last and under its own
 * name. A bed with no ground to prepare has the card for its clearings alone. The card is no
 * activity. See docs/activities.md, "Clearing mulch and plants".
 */
export function BedActivityList<T extends { id: string }>({
  items,
  activityFor,
  statusFor,
  render,
  renderSteps,
}: {
  items: readonly T[];
  activityFor: (item: T) => ActivityProposal;
  statusFor: (item: T) => PlanItemStatus;
  render: (item: T, name?: string) => ReactNode;
  /** Draws around the card of the preparation what the list adds for its steps. */
  renderSteps?: (steps: readonly T[], card: ReactNode) => ReactNode;
}) {
  const { t } = useI18n();
  const list = useRef<HTMLUListElement>(null);
  const clearings = items.filter((item) => clearsLeavingArea(activityFor(item)));
  const ground = clearings.length
    ? items.find((item) => activityFor(item).type === 'layout' && statusFor(item) !== 'cancelled')
    : undefined;
  const steps = ground ? [...clearings, ground] : clearings;
  const statuses = steps.map(statusFor);
  const left = statuses.filter((status) => status === 'remaining' || status === 'scheduled').length;
  const done = !left && statuses.includes('completed');
  const finished = done ? t('activity.status.completed') : undefined;
  return (
    <GroupFrame value={list}>
      <ul ref={list} className="space-y-3 p-2 sm:p-4">
        {items.map((item) => {
          if (!steps.includes(item)) return <li key={item.id}>{render(item)}</li>;
          // The card stands where the first of its steps would.
          if (item !== steps[0]) return null;
          return (
            <li key="preparation">
              {(renderSteps ?? alone)(
                steps,
                <DraftActivityDisclosure
                  title={t('activity.type.layout')}
                  summary={left ? t('planning.stepsLeft', { count: left }) : finished}
                  done={done}
                >
                  <ul aria-label={t('activity.type.layout')} className="space-y-2">
                    {steps.map((step) => (
                      <li key={step.id}>{render(step, step === ground ? t('planning.groundWork') : undefined)}</li>
                    ))}
                  </ul>
                </DraftActivityDisclosure>,
              )}
            </li>
          );
        })}
      </ul>
    </GroupFrame>
  );
}

// A preparation the list adds nothing to: its card as it is.
const alone = (_: unknown, card: ReactNode): ReactNode => card;
