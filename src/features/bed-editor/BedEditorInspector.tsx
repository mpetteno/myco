import { useFieldPrefix } from '../../shared/ui/FieldScope';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { BedSuggestions } from '../suggestions/BedSuggestions';
import { AreaFields } from '../area-editor/AreaFields';
import { Button } from '../../shared/ui/Button';
import { GeometryForm } from '../../shared/ui/GeometryForm';
import type { Bed, BedDetails } from '../beds/bed';
import { BedForm } from '../beds/BedForm';
import { BedAreaControls } from './BedAreaControls';
import { BedPlantingSettings } from './BedPlantingSettings';
import { BedRecap } from './BedRecap';
import type { BedEditorTool } from './BedEditorToolbar';
import type { useBedEditor } from './useBedEditor';

type BedEditorInspectorProps = { bed: Bed; tool: BedEditorTool; open: boolean;
  editor: ReturnType<typeof useBedEditor>; onClose: () => void;
  onCopyArea?: () => void; onPasteArea?: () => void;
  onPosition?: (position: { xCm: number; yCm: number }) => string | null;
  onSaveDetails: (details: BedDetails) => string | null; onDelete: () => void; onCopy: () => void; copyMessage: string; onEditArea: () => void; historyDraft?: boolean };

export function BedEditorInspector({ bed, tool, open, editor, onClose, onSaveDetails, onPosition, onDelete, onCopy, copyMessage, onEditArea,historyDraft,onCopyArea,onPasteArea }: BedEditorInspectorProps) {
  const { t } = useI18n();
  const prefix=useFieldPrefix();
  const titles = { area: t('editor.areas'), bed: t('editor.bedSettings'), recap: t('editor.bedSummary'), suggestions: t('editor.suggestions') };
  return <aside id={`${prefix}bed-inspector`} aria-label={titles[tool]}
    className={`${open ? 'flex' : 'hidden'} absolute inset-x-0 bottom-24 z-20 h-[65%] max-h-[calc(100%-6rem)] min-h-0 shrink-0 flex-col rounded-t-xl border-t border-stone-200 bg-white shadow-xl lg:static lg:flex lg:h-auto lg:max-h-none lg:w-80 lg:rounded-none lg:border-t-0 lg:border-l lg:shadow-none xl:w-96 dark:border-stone-800 dark:bg-stone-900`}>
    <div className="flex min-h-12 shrink-0 items-center justify-between gap-2 border-b border-stone-200 px-4 dark:border-stone-800">
      <h2 className="min-w-0 flex-1 font-semibold">{titles[tool]}</h2>
      <button type="button" onClick={() => { onClose(); document.getElementById(`${prefix}bed-tool-${tool}`)?.focus(); }} className="min-h-11 cursor-pointer rounded-lg px-2 text-sm focus-visible:outline-2 focus-visible:outline-green-600 lg:hidden">{t('editor.hideControls')}</button>
    </div>
    <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4">
      {tool === 'area' && <>
        <BedAreaControls editor={editor} />
        <AreaFields bed={bed} editor={editor} />
        <BedAreaControls editor={editor} actionsOnly onCopyArea={onCopyArea} onPasteArea={onPasteArea} />
        <BedPlantingSettings bed={bed} editor={editor} />
      </>}
      {tool === 'recap' && <BedRecap bed={bed} editor={editor} />}
      {tool === 'suggestions' && <BedSuggestions editor={editor} onEditMulch={() => {
        onEditArea();
        requestAnimationFrame(() => {
          const controls = document.getElementById(`${prefix}area-mulch-controls`) as HTMLDetailsElement | null;
          if (controls) { controls.open = true; controls.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); controls.querySelector('summary')?.focus(); }
        });
      }} />}
      {tool === 'bed' && <>
        <BedForm bed={bed} onSave={onSaveDetails} />
        {onPosition && <GeometryForm id="bed-position" value={bed} container="garden" onSave={onPosition} />}
        <p className="text-xs text-stone-600 dark:text-stone-400">{historyDraft ? t('editor.bedHistoryHelp') : t('editor.bedSettingsHelp')}</p>
        {!historyDraft && <><div className="space-y-3"><Button variant="secondary" onClick={onCopy}>{t('editor.copyBed')}</Button>
          <p role="status" className="text-sm empty:hidden">{copyMessage}</p></div>
        <Button variant="danger" onClick={onDelete}>{t('editor.deleteBed')}</Button></>}
      </>}
    </div>
  </aside>;
}
