import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import { describeGround } from '@/features/drafts/hooks/draftHistory';
import type { RecordedGround } from '@/features/drafts/hooks/draftHistory';
import type { BedHistoryScope } from '@/features/drafts/types/historyPanel';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { subduedText } from '@/shared/ui/classNames';
import { formatDay } from '@/shared/units/days';

import { BedGroundHistory } from './BedGroundHistory';
import { GroundDetails } from './GroundDetails';

type Props = { ground: RecordedGround; bedScope?: BedHistoryScope };

export function GroundHistory({ ground, bedScope }: Props) {
  const { t, locale } = useI18n();
  const { latest } = ground;
  if (!latest) return <p>{t('draftHistory.noState')}</p>;
  return (
    <>
      <p className={subduedText}>{t('draftHistory.lastRecorded', { date: formatDay(latest.date, locale) })}</p>
      {bedScope ? (
        <BedGroundHistory ground={ground} scope={bedScope} />
      ) : (
        <GardenGround ground={ground} latest={latest} />
      )}
    </>
  );
}

// The ground of every bed of the latest recorded layout.
function GardenGround({ ground, latest }: { ground: RecordedGround; latest: GardenEventSnapshot }) {
  const { t } = useI18n();
  if (!latest.document.beds.length) return <p>{t('draftHistory.noBeds')}</p>;
  return latest.document.beds.map((item) => (
    <section key={item.id} className="space-y-1">
      <h3 className="font-semibold">{item.name}</h3>
      <GroundDetails details={describeGround(ground, [item], { includePrevious: false })} />
    </section>
  ));
}
