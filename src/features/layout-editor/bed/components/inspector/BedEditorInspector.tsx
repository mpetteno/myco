import type { Bed, BedDetails } from '@/domain/layout/bed';
import { GRID_SIZE_CM } from '@/domain/layout/garden';
import { AdviceTabs } from '@/features/advice/components/AdviceTabs';
import { BedSuggestions } from '@/features/advice/components/BedSuggestions';
import { UpcomingWork } from '@/features/advice/components/UpcomingWork';
import type { AdviceView } from '@/features/advice/utils/adviceViews';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { AreaFields } from '@/features/layout-editor/area/components/AreaFields';
import type { BedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import type { BedAdvicePlanning } from '@/features/layout-editor/bed/types/bedPage';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { useFieldPrefix } from '@/shared/ui/FieldScope';
import { GeometryForm } from '@/shared/ui/GeometryForm';
import { Hint } from '@/shared/ui/Hint';

import { BedAreaControls } from './BedAreaControls';
import { BedAreaScopeField } from './BedAreaScopeField';
import type { BedEditorTool } from './BedEditorToolbar';
import { BedForm } from './BedForm';
import { BedInspectorPanel } from './BedInspectorPanel';
import { BedPlantingSettings } from './BedPlantingSettings';
import { BedRecap } from './BedRecap';

type BedEditorInspectorProps = {
  bed: Bed;
  editor: BedEditor;
  /** Whether the garden changed elsewhere: every field and action waits for Reload, though the panel still closes. */
  locked: boolean;
  /** The tool shown; open undefined lets the panel follow the screen width. */
  panel: { tool: BedEditorTool; open?: boolean; onClose: () => void };
  /** The advice tabs: planning offers the upcoming work, revision names the garden version it reads. */
  advice: {
    planning?: BedAdvicePlanning;
    view: AdviceView;
    onView: (view: AdviceView) => void;
    historyRevision?: string;
    onSelectArea: (id: string | null) => void;
  };
  /** What the selected area's controls offer; deletionDisabled guards removing every area. */
  areas: { deletionDisabled: boolean; onCopy?: () => void; onPaste?: () => void };
  /** The bed's own settings: saving, placing, copying and deleting it. */
  settings: {
    onSaveDetails: (details: BedDetails) => string | null;
    onPosition?: (position: { xCm: number; yCm: number }) => string | null;
    onDelete: () => void;
    onCopy: () => void;
    copyMessage: string;
    historyDraft?: boolean;
  };
};

/** The bed editor's inspector: the selected area, the recap, advice, or the bed's settings. */
export function BedEditorInspector({ bed, editor, locked, panel, advice, areas, settings }: BedEditorInspectorProps) {
  const { tool, open, onClose } = panel;
  const { planning, view: adviceView, onView: onAdviceView, historyRevision, onSelectArea } = advice;
  const { deletionDisabled: areaDeletionDisabled, onCopy: onCopyArea, onPaste: onPasteArea } = areas;
  const { onSaveDetails, onPosition, onDelete, onCopy, copyMessage, historyDraft } = settings;
  const { t } = useI18n();
  const prefix = useFieldPrefix();
  const display = useCatalogueText();
  const selected = editor.draft.selected;
  const focusTarget = tool === 'area' ? 'bed-area-canvas' : `bed-tool-${tool}`;
  const titles = {
    area: t('editor.areas'),
    bed: t('editor.bedSettings'),
    recap: t('editor.bedSummary'),
    suggestions: t('editor.advice'),
  };
  return (
    <BedInspectorPanel
      title={titles[tool]}
      subtitle={tool === 'suggestions' ? bed.name : undefined}
      open={open}
      focusTarget={focusTarget}
      onClose={onClose}
      phoneFull
      phoneBackLabel={t('editor.backBed')}
    >
      <fieldset disabled={locked} className="min-w-0 space-y-4">
        {tool === 'area' && selected && (
          <>
            <div id={`${prefix}selected-area-name`} className="text-sm font-medium">
              {t('editor.areaNumber', { number: editor.draft.plan.areas.indexOf(selected) + 1 })} ·{' '}
              {display.area(selected, t)}
            </div>
            <AreaFields bed={bed} editor={editor} />
            <BedAreaControls key={selected.id} editor={editor} onCopyArea={onCopyArea} onPasteArea={onPasteArea} />
          </>
        )}
        {tool === 'recap' && <BedRecap bed={bed} editor={editor} areaDeletionDisabled={areaDeletionDisabled} />}
        {tool === 'suggestions' && (
          <>
            {planning && <AdviceTabs view={adviceView} onChange={onAdviceView} />}
            <BedAreaScopeField
              id="bed-advice-area"
              areas={editor.draft.plan.areas}
              selectedId={selected?.id}
              onSelect={onSelectArea}
            />
            {planning && adviceView === 'upcoming' ? (
              <UpcomingWork
                {...planning}
                userId={editor.userId}
                revision={historyRevision ?? ''}
                scope={{ bedId: bed.id, areaId: selected?.id }}
              />
            ) : (
              <BedSuggestions editor={editor} />
            )}
          </>
        )}
        {tool === 'bed' && (
          <>
            <BedForm bed={bed} onSave={onSaveDetails} />
            {onPosition && (
              <GeometryForm
                id="bed-position"
                value={bed}
                container="garden"
                gridCm={GRID_SIZE_CM}
                onSave={onPosition}
              />
            )}
            <BedPlantingSettings editor={editor} />
            <Hint>{historyDraft ? t('editor.bedHistoryHelp') : t('editor.bedSettingsHelp')}</Hint>
            {!historyDraft && (
              <>
                <div className="space-y-3">
                  <Button variant="secondary" onClick={onCopy}>
                    {t('editor.copyBed')}
                  </Button>
                  <p role="status" className="text-sm empty:hidden">
                    {copyMessage}
                  </p>
                </div>
                <Button variant="danger" onClick={onDelete}>
                  {t('editor.deleteBed')}
                </Button>
              </>
            )}
          </>
        )}
      </fieldset>
    </BedInspectorPanel>
  );
}
