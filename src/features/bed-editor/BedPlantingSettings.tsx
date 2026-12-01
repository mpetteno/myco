import { useI18n } from '../../shared/i18n/I18nProvider';
import { useState } from 'react';
import { Button } from '../../shared/ui/Button';
import { Sheet } from '../../shared/ui/Sheet';
import type { Bed } from '../beds/bed';
import type { useBedEditor } from './useBedEditor';

export function BedPlantingSettings({ bed, editor }: { bed: Bed; editor: ReturnType<typeof useBedEditor> }) {
  const { t } = useI18n();
  const { draft } = editor;
  const [confirmClear, setConfirmClear] = useState(false);
  return <details className="space-y-3 border-t border-stone-200 pt-3 dark:border-stone-800">
    <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">{t('editor.planTools')}</summary>
    <p className="text-sm text-stone-600 dark:text-stone-400">{t('editor.refreshHelp')}</p>
    <Button variant="secondary" disabled={draft.loading} onClick={draft.retry}>{t('editor.refreshReferences')}</Button>
    {(bed.areaPlan || bed.plantingPlan || draft.plan.areas.length > 0) && <Button variant="danger" onClick={() => setConfirmClear(true)}>{t('editor.clearPlan')}</Button>}
    {confirmClear && <Sheet title={t('editor.clearPlanTitle')} onClose={() => setConfirmClear(false)}>
      <div className="space-y-4">
        <p className="text-sm">{t('editor.clearPlanHelp', { name: bed.name })}</p>
        <Button variant="danger" onClick={() => { editor.clearPlan(); setConfirmClear(false); }}>{t('editor.clearAll')}</Button>
        <Button variant="secondary" onClick={() => setConfirmClear(false)}>{t('editor.keepAreas')}</Button>
      </div>
    </Sheet>}
  </details>;
}
