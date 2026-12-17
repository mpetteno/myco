import type { RefObject } from 'react';

import type { PhoneTab } from '@/features/garden-workspace/types/phoneWorkspace';
import { phoneTabLabels } from '@/features/garden-workspace/utils/phoneTabs';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { WorkspaceNav } from '@/shared/navigation/WorkspaceNav';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { BackButton } from '@/shared/ui/BackButton';
import { PageHeader } from '@/shared/ui/PageHeader';
import { PageTitle } from '@/shared/ui/PageTitle';

type Props = {
  tab: PhoneTab;
  gardenName: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onChooseGarden: () => void;
  onCalendar: () => void;
  /** Goes back to the recap from another tab. */
  onRecap: () => void;
};

export function PhoneMainHeader({ tab, gardenName, headingRef, onChooseGarden, onCalendar, onRecap }: Props) {
  const { t } = useI18n();
  const recap = tab === 'recap';
  return (
    <PageHeader
      back={
        <BackButton
          label={t(recap ? 'catalogue.backToGardens' : 'phone.backToRecap')}
          onClick={recap ? onChooseGarden : onRecap}
        />
      }
      actions={
        <>
          <ThemeToggle />
          <WorkspaceNav phoneMenu onChooseGardens={onChooseGarden} onOpenCalendar={onCalendar} />
        </>
      }
    >
      <PageTitle ref={headingRef} title={recap ? gardenName : t(phoneTabLabels[tab])} />
    </PageHeader>
  );
}
