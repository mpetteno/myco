import type { BedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';

export function BedPlantingSettings({ editor }: { editor: BedEditor }) {
  const { t } = useI18n();
  const { draft } = editor;
  return (
    <details className="space-y-3 border-t border-stone-200 pt-3 dark:border-stone-800">
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">{t('editor.planTools')}</summary>
      <Hint size="sm">{t('editor.refreshHelp')}</Hint>
      <Button variant="secondary" disabled={draft.loading} onClick={draft.retry}>
        {t('editor.refreshReferences')}
      </Button>
    </details>
  );
}
