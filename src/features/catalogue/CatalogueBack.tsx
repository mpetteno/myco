import { useI18n } from '../../shared/i18n/I18nProvider';
import { usePageBackAction, usePageBackLabel } from '../../shared/navigation/PageBackNavigation';
import { useGuardedBack } from '../../shared/navigation/WorkspaceNavigation';
import { BackButton } from '../../shared/ui/BackButton';

export function CatalogueBack({
  onBack,
  disabled = false,
  label,
}: {
  onBack: () => void;
  disabled?: boolean;
  label?: string;
}) {
  const { t } = useI18n();
  const back = useGuardedBack(onBack);
  const scopedLabel = usePageBackLabel();
  const destination = label ?? scopedLabel ?? t('catalogue.cancel');
  const inHeader = usePageBackAction({ label: destination, disabled, onClick: back });
  return inHeader ? null : <BackButton label={destination} disabled={disabled} onClick={back} showLabel />;
}
