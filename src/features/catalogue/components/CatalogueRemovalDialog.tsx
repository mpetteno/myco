import { useRef, useState } from 'react';

import { useCatalogueSaved } from '@/features/catalogue/hooks/useCatalogueSaved';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Sheet } from '@/shared/ui/Sheet';

export function CatalogueRemovalDialog({
  name,
  removesGuidance = false,
  removesCropGuidance = false,
  onRemove,
  onRemoved,
  onCancel,
}: {
  name: string;
  removesGuidance?: boolean;
  removesCropGuidance?: boolean;
  onRemove: () => Promise<void>;
  onRemoved: () => void;
  onCancel: () => void;
}) {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const catalogueSaved = useCatalogueSaved();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);
  async function remove() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError('');
    try {
      await onRemove();
      await catalogueSaved();
      onRemoved();
    } catch (problem) {
      setError(errorText(problem, t));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return (
    <Sheet title={t('catalogue.removeTitle', { name })} dismissible={!pending} onClose={onCancel}>
      <div className="space-y-4">
        <p>{t('catalogue.removeDescription')}</p>
        {removesGuidance && <p>{t('catalogue.removeCultivarGuidance')}</p>}
        {removesCropGuidance && <p>{t('catalogue.removeCropGuidance')}</p>}
        <ErrorText role="alert">{error}</ErrorText>
        <Button type="button" variant="danger" disabled={pending} onClick={() => void remove()}>
          {t(pending ? 'catalogue.removing' : 'catalogue.confirmRemove')}
        </Button>
        <Button type="button" variant="secondary" disabled={pending} onClick={onCancel}>
          {t('catalogue.cancelRemoval')}
        </Button>
      </div>
    </Sheet>
  );
}
