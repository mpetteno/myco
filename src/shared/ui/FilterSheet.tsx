import type { ReactNode } from 'react';

import { useI18n } from '@/shared/i18n/I18nProvider';

import { Button } from './Button';
import { Sheet } from './Sheet';

export function FilterSheet({
  children,
  onApply,
  onClear,
  onClose,
}: {
  children: ReactNode;
  onApply: () => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <Sheet title={t('filters.title')} onClose={onClose}>
      <div className="space-y-4">
        {children}
        <div data-phone-form-actions className="grid grid-cols-2 gap-2">
          <Button type="button" variant="secondary" onClick={onClear}>
            {t('filters.clear')}
          </Button>
          <Button type="button" onClick={onApply}>
            {t('filters.apply')}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
