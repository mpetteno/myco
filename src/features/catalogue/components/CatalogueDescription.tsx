import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';

export function CatalogueDescription({ isAdmin }: { isAdmin: boolean }) {
  const { t } = useI18n();
  return (
    <Hint size="sm" className="leading-relaxed">
      {t(isAdmin ? 'catalogue.accessAdmin' : 'catalogue.accessReader')}
    </Hint>
  );
}
