import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { MAX_AREAS } from '../area-editor/areaPlan';
import type { useBedEditor } from './useBedEditor';

export function BedAreaControls({
  editor,
  onCopyArea,
  onPasteArea,
}: {
  editor: ReturnType<typeof useBedEditor>;
  onCopyArea?: () => void;
  onPasteArea?: () => void;
}) {
  const { t } = useI18n();
  const { draft } = editor;
  return (
    <details open className="space-y-3">
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">{t('editor.areaActions')}</summary>
      {draft.selected?.kind === 'rows' && 'pattern' in draft.selected && draft.selected.pattern.kind !== 'single' && (
        <p className="text-xs text-stone-600 dark:text-stone-400">{t('editor.splitHelp')}</p>
      )}
      <Button variant="secondary" disabled={!onCopyArea} onClick={onCopyArea}>
        {t('editor.copyArea')}
      </Button>
      <Button variant="secondary" disabled={!onPasteArea || draft.plan.areas.length >= MAX_AREAS} onClick={onPasteArea}>
        {t('editor.pasteArea')}
      </Button>
      <Button
        variant="secondary"
        disabled={!draft.selected || draft.plan.areas.length >= MAX_AREAS}
        onClick={draft.splitSelected}
      >
        {t('editor.splitArea')}
      </Button>
      <Button variant="danger" disabled={!draft.selected} onClick={draft.removeSelected}>
        {t('editor.removeArea')}
      </Button>
    </details>
  );
}
