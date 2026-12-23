import { useState } from 'react';

import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ConfirmSheet } from '@/shared/ui/ConfirmSheet';

export function DeleteAllAreas({
  bedName,
  onDelete,
  disabled,
}: {
  bedName: string;
  onDelete: () => void;
  disabled: boolean;
}) {
  const { t } = useI18n();
  const [confirm, setConfirm] = useState(false);
  const label = t('editor.deleteAllAreas');
  return (
    <div className="border-t border-stone-200 pt-4 dark:border-stone-800">
      <Button variant="danger" disabled={disabled} onClick={() => setConfirm(true)}>
        {label}
      </Button>
      {confirm && (
        <ConfirmSheet
          title={t('editor.deleteAllAreasTitle')}
          actionLabel={label}
          cancelLabel={t('editor.keepAreas')}
          onConfirm={async () => {
            if (disabled) return;
            onDelete();
            setConfirm(false);
          }}
          onCancel={() => setConfirm(false)}
        >
          <p className="text-sm">{t('editor.deleteAllAreasHelp', { name: bedName })}</p>
        </ConfirmSheet>
      )}
    </div>
  );
}
