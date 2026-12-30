import type { ReactNode } from 'react';

import { companionCrop, itemProposal, rowProposal } from '@/domain/activities/draftActivities';
import { plantingActivity } from '@/domain/activities/draftActivityTiming';
import { groupStatus } from '@/domain/activities/planCards';
import type { PlanGroup } from '@/domain/activities/planCards';
import { planItemTitle } from '@/domain/activities/planReview';
import { useCareCounts } from '@/features/calendar/hooks/useCareCounts';
import { useCareGarden } from '@/features/calendar/hooks/useCareGarden';
import { usePlannerView } from '@/features/planning/hooks/plannerContext';
import type { PlanListPart } from '@/features/planning/types/draftPlanScreen';
import { itemSummary } from '@/features/planning/utils/itemSummary';
import { firstOfPlace, plantedPlace } from '@/features/planning/utils/plantedPlace';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { CheckboxField } from '@/shared/ui/CheckboxField';
import { StatusText } from '@/shared/ui/StatusText';

import { PlanItemCard } from './cards/PlanItemCard';
import { PlantingCare } from './cards/PlantingCare';
import { SowingCard } from './cards/SowingCard';
import { TransplantCard } from './cards/TransplantCard';
import { DraftActivityDisclosure } from './DraftActivityDisclosure';
import { DraftActivityGroups } from './DraftActivityGroups';
import type { GroupReaders } from './DraftActivityGroups';

// What the boxes that choose activities read: the choice, and whether it can be changed now.
type Choosing = PlanListPart['together'] & Pick<PlanListPart, 'disabled'>;

// A box for several activities, with its label written or only read out.
type SeveralBoxProps = { ids: readonly string[]; choosing: Choosing; label: string; labelHidden?: boolean };

// What a card is drawn with: `care` is how many cares are to do for what the item planted.
type GroupCardProps = { item: PlanGroup; unneeded: boolean; done: boolean; care: number; name?: string };

/** The activities of a plan draft by bed, each as its card. */
export function PlanActivityList({ list }: { list: PlanListPart }) {
  const { t } = useI18n();
  const { positionPlans, reference, unneeded } = list;
  // The care to do of each line whose planting is done, said on its card and on its bed's line.
  const places = list.groups.map((group) => plantedPlace(group, list.documents.garden));
  const counts = useCareCounts(useCareGarden(usePlannerView().garden), places);
  const care = new Map(list.groups.map(({ id }, index) => [id, counts[index]]));
  // A place two lines planted has its care once on its bed's line.
  const counted = new Set(list.groups.filter((_, index) => firstOfPlace(places, index)).map(({ id }) => id));
  const readers: GroupReaders<PlanGroup> = {
    activityFor: (item) =>
      item.kind === 'transplant-card' || item.kind === 'sowing-card' ? item.proposal : itemProposal(item),
    // A dressing with nothing to spread counts as little as cancelled work.
    statusFor: (item) => (unneeded.has(item.id) ? 'cancelled' : groupStatus(item, positionPlans)),
    cropFor: (item) =>
      item.kind === 'transplant-card' || item.kind === 'sowing-card'
        ? item.items.map((member) => companionCrop(itemProposal(member))).find(Boolean)
        : companionCrop(itemProposal(item)),
    careFor: (item) => (counted.has(item.id) ? (care.get(item.id) ?? 0) : 0),
  };
  const choosing: Choosing = { ...list.together, disabled: list.disabled };
  return (
    <>
      {!list.rowsWithCuts.length && <p className="text-sm">{t('planning.noneSelected')}</p>}
      {reference.loadFailed &&
        list.projectedRows.some(
          (row) => row.activityType === 'seedbed_sowing' || plantingActivity(rowProposal(row)),
        ) && (
          <div className="space-y-2">
            <StatusText>{t('suggestions.referencesFailed')}</StatusText>
            <Button type="button" variant="secondary" onClick={reference.retry}>
              {t('suggestions.retry')}
            </Button>
          </div>
        )}
      <DraftActivityGroups
        items={list.groups}
        readers={readers}
        documents={list.documents}
        initiallyOpenBed={list.initiallyOpenBed}
        renderAbove={(items) => <ChooseAll items={items} choosing={choosing} />}
        renderSteps={(steps, card) => (
          <ChoosableSteps items={steps} choosing={choosing}>
            {card}
          </ChoosableSteps>
        )}
        render={(item, name) => (
          <Choosable item={item} choosing={choosing}>
            <PlanGroupCard
              item={item}
              unneeded={unneeded.has(item.id)}
              done={readers.statusFor(item) === 'completed'}
              care={care.get(item.id) ?? 0}
              name={name}
            />
          </Choosable>
        )}
      />
    </>
  );
}

// The box that chooses every activity of a bed that can be recorded with others.
function ChooseAll({ items, choosing }: { items: readonly PlanGroup[]; choosing: Choosing }) {
  const { t } = useI18n();
  const ids = choosableIds(items, choosing);
  if (ids.length < 2) return null;
  return (
    <div className="px-2 pt-2 sm:px-4">
      <SeveralBox ids={ids} choosing={choosing} label={t('planning.chooseAll', { count: ids.length })} />
    </div>
  );
}

// The card of a preparation with the box that chooses all its steps that can be recorded with others.
function ChoosableSteps({
  items,
  choosing,
  children,
}: {
  items: readonly PlanGroup[];
  choosing: Choosing;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const ids = choosableIds(items, choosing);
  if (!ids.length) return children;
  const label = t('planning.chooseSteps', { activity: t('activity.type.layout'), count: ids.length });
  return (
    <div className="flex items-start gap-4">
      <SeveralBox ids={ids} choosing={choosing} label={label} labelHidden />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

// A box for several activities: ticked when they are all chosen, and it chooses or leaves them all.
function SeveralBox({ ids, choosing, label, labelHidden }: SeveralBoxProps) {
  const { chosen, choose, disabled } = choosing;
  const count = ids.filter((id) => chosen.has(id)).length;
  return (
    <CheckboxField
      label={label}
      labelHidden={labelHidden}
      checked={count === ids.length}
      // Some of them chosen is neither: the browser draws the box half full.
      ref={(box) => {
        if (box) box.indeterminate = count > 0 && count < ids.length;
      }}
      disabled={disabled}
      onChange={(event) => choose(ids, { chosen: event.target.checked })}
    />
  );
}

// Those of the activities that can be recorded with others.
const choosableIds = (items: readonly PlanGroup[], { choosable }: Choosing): string[] =>
  items.map(({ id }) => id).filter((id) => choosable.has(id));

// A card with the box that chooses its activity, when it can be recorded with others.
function Choosable({ item, choosing, children }: { item: PlanGroup; choosing: Choosing; children: ReactNode }) {
  const { t } = useI18n();
  const { choosable, chosen, choose, disabled } = choosing;
  const activity = choosable.get(item.id);
  if (activity === undefined) return children;
  return (
    <div className="flex items-start gap-4">
      <CheckboxField
        label={t('planning.chooseActivity', { activity })}
        labelHidden
        checked={chosen.has(item.id)}
        disabled={disabled}
        onChange={(event) => choose([item.id], { chosen: event.target.checked })}
      />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

// A transplant or sowing card, or the disclosure of a single activity, under `name` when the list gives it one.
function PlanGroupCard({ item, unneeded, done, care, name }: GroupCardProps) {
  const { t, locale } = useI18n();
  const { garden, review } = usePlannerView();
  if (item.kind === 'transplant-card') return <TransplantCard card={item} done={done} care={care} />;
  if (item.kind === 'sowing-card') return <SowingCard card={item} done={done} />;
  return (
    <DraftActivityDisclosure
      title={name ?? planItemTitle(item, { garden, base: review.base })}
      summary={unneeded ? t('amendment.none') : itemSummary(item, { t, locale })}
      care={care}
      done={done}
    >
      <PlanItemCard item={item} />
      {item.kind !== 'cancelled' && (
        <PlantingCare
          activity={itemProposal(item)}
          day={(item.kind === 'draft' ? item.row.plannedDate : item.activity.date) || undefined}
          planted={item.kind === 'completed'}
        />
      )}
    </DraftActivityDisclosure>
  );
}
