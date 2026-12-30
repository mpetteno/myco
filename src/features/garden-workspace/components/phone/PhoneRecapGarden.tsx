import type { ReactNode } from 'react';

import type { PhonePlace, PhoneStatus } from '@/features/garden-workspace/types/phoneWorkspace';
import { GardenSummary } from '@/features/layout-editor/garden/components/GardenSummary';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatDay } from '@/shared/units/days';

type Props = {
  place: PhonePlace;
  status: PhoneStatus;
  /** The plant statistics and the recent work, shown after the crops, or alone while nothing is recorded. */
  children: ReactNode;
};

/** The garden as last recorded, summed up, or that nothing is recorded yet. */
export function PhoneRecapGarden({ place, status, children }: Props) {
  const { t, locale } = useI18n();
  const { garden, recordedDate } = place;
  const { recapLoading, recapError, workLoaded, workError } = status;
  if (recordedDate)
    return (
      <>
        <p className="text-sm font-medium">{t('workspace.effective', { date: formatDay(recordedDate, locale) })}</p>
        <GardenSummary garden={garden} phoneLayout afterCrops={children} />
      </>
    );
  return (
    <>
      {workLoaded && !workError && !recapLoading && !recapError && (
        <p className="text-sm">{t('phone.noRecordedGarden')}</p>
      )}
      {children}
    </>
  );
}
