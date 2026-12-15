import type { RefObject } from 'react';

import type { PhoneTab } from '@/features/garden-workspace/types/phoneWorkspace';
import { phoneTabLabels } from '@/features/garden-workspace/utils/phoneTabs';
import type { AppUser } from '@/shared/account/appUser';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { PageHeader } from '@/shared/ui/PageHeader';

type Props = {
  tab: PhoneTab;
  gardenName: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
  user: AppUser;
  onChooseGarden: () => void;
  onCalendar: () => void;
  /** Goes back to the recap from another tab. */
  onRecap: () => void;
};

export function PhoneMainHeader({ tab, gardenName, headingRef, user, onChooseGarden, onCalendar, onRecap }: Props) {
  const { t } = useI18n();
  const recap = tab === 'recap';
  return (
    <PageHeader
      title={recap ? gardenName : t(phoneTabLabels[tab])}
      back={{
        label: t(recap ? 'catalogue.backToGardens' : 'phone.backToRecap'),
        onClick: recap ? onChooseGarden : onRecap,
      }}
      actions={
        <>
          <ThemeToggle />
          <WorkspaceNav user={user} phoneMenu onChooseGardens={onChooseGarden} onOpenCalendar={onCalendar} />
        </>
      }
      heading={{ ref: headingRef }}
    />
  );
}
