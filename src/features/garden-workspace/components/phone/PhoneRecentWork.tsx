import type { WorkEntry } from '@/domain/activities/workModel';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { PhoneActivityList } from './PhoneActivityList';

type Props = {
  entries: readonly WorkEntry[];
  onOpen: (entry: WorkEntry) => void;
  onShowCompleted: () => void;
};

export function PhoneRecentWork({ entries, onOpen, onShowCompleted }: Props) {
  const { t } = useI18n();
  const recent = entries
    .filter((item) => item.status === 'completed')
    .slice(-3)
    .reverse();
  return (
    <section className="space-y-2">
      <h2 className="text-base font-semibold">{t('phone.recentWork')}</h2>
      {recent.length > 0 ? (
        <>
          <PhoneActivityList entries={recent} onOpen={onOpen} />
          <Button variant="secondary" onClick={onShowCompleted}>
            {t('phone.viewCompleted')}
          </Button>
        </>
      ) : (
        <p className="text-sm">{t('phone.noCompletedWork')}</p>
      )}
    </section>
  );
}
