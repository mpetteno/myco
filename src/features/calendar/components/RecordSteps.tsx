import { useI18n } from '@/shared/i18n/I18nProvider';

import { MonthHeader } from './MonthHeader';

type Props = {
  /** Goes to the record before the one shown. Without it the arrow is off. */
  onPrevious: (() => void) | undefined;
  onNext: (() => void) | undefined;
};

/** The header of a month grid whose arrows step between recorded versions instead of months. */
export function RecordSteps({ onPrevious, onNext }: Props) {
  const { t } = useI18n();
  return (
    <MonthHeader
      previousLabel={t('workspace.previousRecord')}
      nextLabel={t('workspace.nextRecord')}
      onPrevious={onPrevious}
      onNext={onNext}
    />
  );
}
