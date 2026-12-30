import type { ReactNode, RefObject } from 'react';

import type { PhoneStatus } from '@/features/garden-workspace/types/phoneWorkspace';
import { phoneScrollClass } from '@/features/garden-workspace/utils/phoneTabs';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { StatusText } from '@/shared/ui/StatusText';

type Props = {
  shown: boolean;
  scrollRef: RefObject<HTMLDivElement | null>;
  status: PhoneStatus;
  /** The work retry, when the work could not be read. */
  retry: ReactNode;
  onRefresh: () => void;
  /** Adds work without a draft; absent until the garden's beds are read. */
  onAdd?: () => void;
  /** The agenda, once there is work to list. */
  children: ReactNode;
};

/** The phone's Activities tab: what is being read and Refresh, around the agenda the workspace places inside. */
export function PhoneAgendaTab({ shown, scrollRef, status, retry, onRefresh, onAdd, children }: Props) {
  const { t } = useI18n();
  return (
    <div ref={scrollRef} hidden={!shown} inert={!shown} className={phoneScrollClass}>
      <div className="phone-content space-y-6">
        {retry}
        {!status.workLoaded && <StatusText>{t('common.loading')}</StatusText>}
        {children}
        <Button disabled={!onAdd || status.recordPending} onClick={onAdd}>
          {t('planning.addActivity')}
        </Button>
        <Button variant="secondary" width="auto" disabled={status.refreshing} onClick={onRefresh}>
          {t('phone.refresh')}
        </Button>
      </div>
    </div>
  );
}
