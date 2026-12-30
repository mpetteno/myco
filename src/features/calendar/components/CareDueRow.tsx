import { useId } from 'react';

import type { CareRow } from '@/domain/calendar/careDue';
import { careThenText } from '@/domain/calendar/careThenText';
import { careKindLabels } from '@/domain/catalogue/referenceOptions';
import type { CareRowAction } from '@/features/calendar/types/careDue';
import {
  careCropsText,
  careHistoryText,
  careName,
  carePlaceText,
  careStateText,
} from '@/features/calendar/utils/careText';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useProductCatalogue } from '@/features/catalogue/products/hooks/useProductCatalogue';
import { mulchRuleText } from '@/features/catalogue/utils/careTiming';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import type { ButtonVariant } from '@/shared/ui/Button';
import { faintText, outlinedCard, subduedText } from '@/shared/ui/classNames';
import { Hint } from '@/shared/ui/Hint';

// What a button of a row does, what it says, and how a screen reader hears it with the care's name.
type RowButton = {
  readonly action: CareRowAction;
  readonly label: TranslationKey;
  readonly named: TranslationKey;
  readonly variant: ButtonVariant;
};

const dueActions: readonly RowButton[] = [
  { action: 'done', label: 'care.done', named: 'care.doneNamed', variant: 'primary' },
  { action: 'plan', label: 'care.plan', named: 'care.planNamed', variant: 'secondary' },
  { action: 'skip', label: 'care.skip', named: 'care.skipNamed', variant: 'quiet' },
  { action: 'stopFollowing', label: 'care.stopFollowing', named: 'care.stopFollowingNamed', variant: 'quiet' },
];

// A mulch is laid as a layer of its area, in a draft: here it is only recalled, and put aside.
const mulchActions = dueActions.filter(({ action }) => action === 'skip' || action === 'stopFollowing');

// Care in the calendar is recorded for all its beds at once; it is put aside by unplanning its activities.
const plannedActions: readonly RowButton[] = [
  { action: 'record', label: 'care.recordDone', named: 'care.doneNamed', variant: 'primary' },
];

type Props = {
  row: CareRow;
  /** A choice is being sent. */
  disabled: boolean;
  onAct: (action: CareRowAction) => void;
};

/**
 * One care to do: what it is, its crops, each bed with its areas, when it is due and what the
 * catalogue says to do. It is recorded as done, planned for a day, skipped this time or no longer
 * followed; care its activities already plan is recorded as done for all its beds. A mulch the
 * catalogue advises is recalled here and laid in a draft, so it is only skipped or no longer followed.
 */
export function CareDueRow({ row, disabled, onAct }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const id = useId();
  const words = { t, locale, display };
  const { rule } = row;
  const name = careName(row, words);
  const history = careHistoryText(row, words);
  const notes = display.field('care_rules', { id: rule.id }, 'notes', rule.notes);
  const condition = display.field('care_rules', { id: rule.id }, 'condition_notes', rule.condition_notes);
  const { catalogue: products } = useProductCatalogue({ enabled: !!rule.product_category_id });
  const category = products?.categories.find(({ id }) => id === rule.product_category_id);
  const mulch = rule.kind === 'mulch';
  const toDo = mulch ? mulchActions : dueActions;
  const actions = row.state === 'planned' ? plannedActions : toDo;
  return (
    // A screen reader that moves from care to care hears each by its name, and where it stands.
    <article
      aria-labelledby={`${id}-name`}
      aria-describedby={`${id}-state`}
      className={`space-y-2 bg-white dark:bg-stone-900 ${outlinedCard}`}
    >
      <div className="space-y-1">
        <p className={faintText}>{t(careKindLabels[rule.kind])}</p>
        <strong id={`${id}-name`} className="block leading-snug break-words">
          {name}
        </strong>
        <p className="text-sm break-words">{careCropsText(row, words)}</p>
        <ul className={`text-sm break-words ${subduedText}`}>
          {row.beds.map((bed) => (
            <li key={bed.id}>{carePlaceText(bed, words)}</li>
          ))}
        </ul>
        {mulch && <p className="text-sm break-words">{mulchRuleText(rule, t, locale)}</p>}
        <p id={`${id}-state`} className="text-sm font-medium">
          {careStateText(row, words)}
        </p>
        {rule.then_name && row.step === 1 && <p className="text-sm break-words">{careThenText(rule, words)}</p>}
        {history && <p className={faintText}>{history}</p>}
      </div>
      {(notes || condition || category) && (
        <div className={`space-y-1 text-sm break-words ${subduedText}`}>
          {notes && <p>{notes}</p>}
          {condition && <p>{condition}</p>}
          {category && <p>{t('care.product', { name: display.productCategory(category) })}</p>}
        </div>
      )}
      {mulch && <Hint size="sm">{t('care.mulchInDraft')}</Hint>}
      <div className="flex flex-wrap gap-2">
        {actions.map(({ action, label, named, variant }) => (
          <Button
            key={action}
            type="button"
            variant={variant}
            width="auto"
            disabled={disabled}
            aria-label={t(named, { name })}
            onClick={() => onAct(action)}
          >
            {t(label)}
          </Button>
        ))}
      </div>
    </article>
  );
}
