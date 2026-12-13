import { useState } from 'react';

import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { Sheet } from '../../shared/ui/Sheet';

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
        <Sheet title={t('editor.deleteAllAreasTitle')} onClose={() => setConfirm(false)}>
          <div className="space-y-4">
            <p className="text-sm">{t('editor.deleteAllAreasHelp', { name: bedName })}</p>
            <Button
              variant="danger"
              disabled={disabled}
              onClick={() => {
                onDelete();
                setConfirm(false);
              }}
            >
              {label}
            </Button>
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              {t('editor.keepAreas')}
            </Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
