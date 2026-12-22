import { useI18n } from '@/shared/i18n/I18nProvider';
import { PageBack } from '@/shared/navigation/PageBack';
import { usePageBackLabel } from '@/shared/navigation/pageBackContext';

type Props = {
  onBack: () => void;
  disabled?: boolean;
  /** Where Back goes; else the name the enclosing screen gives it, else "Back to catalogue". */
  label?: string;
};

/** The catalogue's Back, named for the screen it returns to. */
export function CatalogueBack({ onBack, disabled = false, label }: Props) {
  const { t } = useI18n();
  const scopedLabel = usePageBackLabel();
  return <PageBack label={label ?? scopedLabel ?? t('catalogue.cancel')} onBack={onBack} disabled={disabled} />;
}
