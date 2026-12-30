import { useState } from 'react';

import type { CareRow } from '@/domain/calendar/careDue';
import type { CareDue, CareRowAction, CareWorkMode } from '@/features/calendar/types/careDue';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';

import { CareDueRow } from './CareDueRow';
import { CareNotFollowedList } from './CareNotFollowedList';
import { CareWorkDialog } from './CareWorkDialog';

type Props = {
  care: CareDue;
  /** The level of its heading in the page it is in. */
  headingLevel: 2 | 3;
  /** Offers to skip every care listed at once, where the list is that of one planting. */
  skipAll?: boolean;
};

/**
 * «Care to do»: the care the crops in the garden ask for now and in the next days, worked out
 * from the catalogue and never stored, with the ways to skip a care or to stop following it, and
 * under them the care the garden does not follow. Nothing is drawn while there is nothing to say.
 * Care an activity already plans is not skipped: its activity is unplanned.
 */
export function CareDueSection({ care, headingLevel, skipAll = false }: Props) {
  const { t } = useI18n();
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  // The row a dialog is open on, as it was when the dialog opened: the list changes as beds are saved.
  const [open, setOpen] = useState<{ row: CareRow; mode: CareWorkMode }>();

  function act(row: CareRow, action: CareRowAction) {
    if (action === 'skip') care.skip(row);
    else if (action === 'stopFollowing') care.stopFollowing(row);
    else setOpen({ row, mode: action });
  }

  const skippable = care.rows.filter(({ state }) => state !== 'planned');
  // The dialog outlives its row, in the same place of the page: the last bed saved may empty the list.
  return (
    <>
      {!care.empty && (
        <section aria-labelledby={care.headingId} className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Heading id={care.headingId} tabIndex={-1} className="font-semibold">
              {t('care.due')}
            </Heading>
            {skipAll && skippable.length > 1 && (
              <Button
                type="button"
                variant="quiet"
                width="auto"
                disabled={care.pending}
                onClick={() => care.skipAll(skippable)}
              >
                {t('care.skipAll')}
              </Button>
            )}
          </div>
          {care.unread && (
            <div className="space-y-1">
              <ErrorText>{t('care.unread')}</ErrorText>
              <Button type="button" variant="link" onClick={care.retry}>
                {t('common.retry')}
              </Button>
            </div>
          )}
          <ErrorText role="alert">{care.failure && errorText(care.failure, t)}</ErrorText>
          {!care.rows.length && !care.unread && <Hint size="sm">{t('care.none')}</Hint>}
          {care.rows.length > 0 && (
            <ul className="space-y-2">
              {care.rows.map((row) => (
                <li key={row.key}>
                  <CareDueRow row={row} disabled={care.pending} onAct={(action) => act(row, action)} />
                </li>
              ))}
            </ul>
          )}
          {care.notFollowed.length > 0 && (
            <CareNotFollowedList rows={care.notFollowed} disabled={care.pending} onFollowAgain={care.followAgain} />
          )}
        </section>
      )}
      {open && (
        <CareWorkDialog garden={care.garden} row={open.row} mode={open.mode} onClose={() => setOpen(undefined)} />
      )}
    </>
  );
}
