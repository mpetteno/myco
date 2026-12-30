import { useEffect, useRef } from 'react';

import type { Bed } from '@/domain/layout/bed';
import { GRID_SIZE_CM } from '@/domain/layout/garden';
import { BedSuggestions } from '@/features/advice/components/BedSuggestions';
import type { BedAdvice } from '@/features/advice/types/bedAdvice';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { AreaFields } from '@/features/layout-editor/area/components/AreaFields';
import type { BedCatalogues, BedPlanActions, BedPlanView } from '@/features/layout-editor/bed/hooks/useBedEditor';
import type { BedAreaTools, BedInspectorPanel, BedSettingsTool } from '@/features/layout-editor/bed/hooks/useBedPage';
import { clearingTools } from '@/features/layout-editor/bed/utils/bedPanel';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { isOneOf } from '@/shared/types/isOneOf';
import { Button } from '@/shared/ui/Button';
import { useFieldPrefix } from '@/shared/ui/FieldScope';
import { focusFirstInvalid } from '@/shared/ui/focusFirstInvalid';
import { GeometryForm } from '@/shared/ui/GeometryForm';
import { Hint } from '@/shared/ui/Hint';
import { StatusText } from '@/shared/ui/StatusText';

import { BedAreaControls } from './BedAreaControls';
import { BedAreaScopeField } from './BedAreaScopeField';
import { BedForm } from './BedForm';
import { BedSummary } from './BedSummary';
import { InspectorPanel } from './InspectorPanel';
import { PhoneBedNotice } from './PhoneBedNotice';
import { SharedClearing } from './SharedClearing';
import { SharedMulch } from './SharedMulch';
import { SharedReplanting } from './SharedReplanting';
import { SharedTurns } from './SharedTurns';

type BedEditorInspectorProps = {
  bed: Bed;
  plan: BedPlanView;
  catalogues: BedCatalogues;
  suggestions: BedAdvice;
  act: BedPlanActions;
  panel: BedInspectorPanel;
  settings: BedSettingsTool;
  areaTools: BedAreaTools;
};

/** The bed editor's inspector: the selected area, mulch, turns or a clearing for several areas, empty places to plant again, the summary, advice, or the bed's settings. */
export function BedEditorInspector({
  bed,
  plan,
  catalogues,
  suggestions,
  act,
  panel,
  settings,
  areaTools,
}: BedEditorInspectorProps) {
  const { tool } = panel;
  const { t } = useI18n();
  const prefix = useFieldPrefix();
  const display = useCatalogueText();
  const { selected } = plan;
  // Keep editing takes to the value to correct, once its area's fields are drawn.
  const fields = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (panel.corrections) focusFirstInvalid(fields.current);
  }, [panel.corrections]);
  const focusTarget = tool === 'area' ? 'bed-area-canvas' : `bed-tool-${tool}`;
  const titles = {
    area: t('editor.areas'),
    mulch: t('editor.mulchAreas'),
    turns: t('editor.turnsAreas'),
    clearPlants: t('editor.clearPlantsAreas'),
    clearMulch: t('editor.clearMulchAreas'),
    replant: t('editor.replantPlaces'),
    bed: t('editor.bedSettings'),
    summary: t('editor.bedSummary'),
    suggestions: t('editor.advice'),
  };
  return (
    <InspectorPanel
      title={titles[tool]}
      subtitle={tool === 'suggestions' ? bed.name : undefined}
      open={panel.open}
      focusTarget={focusTarget}
      onClose={panel.close}
      phoneBackLabel={t('editor.backBed')}
    >
      <PhoneBedNotice reasons={panel.reasons} message={panel.message} />
      {/* A field reached with the keyboard stops below the notice that stays in view, not under it. */}
      <fieldset
        ref={fields}
        disabled={panel.locked}
        className="min-w-0 space-y-4 [&_:is(input,select,button,summary)]:scroll-mt-24"
      >
        {tool === 'area' && selected && (
          <>
            <div id={`${prefix}selected-area-name`} className="text-sm font-medium">
              {t('editor.areaNumber', { number: plan.areaPlan.areas.indexOf(selected) + 1 })} ·{' '}
              {display.area(selected, t)}
            </div>
            <AreaFields bed={bed} plan={plan} catalogues={catalogues} act={act} />
            <BedAreaControls key={selected.id} plan={plan} act={act} tools={areaTools} />
          </>
        )}
        {tool === 'mulch' && (
          <SharedMulch
            areas={plan.areaPlan.areas}
            together={panel.together}
            catalogues={catalogues}
            onLay={act.mulch.layOnAreas}
          />
        )}
        {tool === 'turns' && (
          <SharedTurns
            areas={plan.areaPlan.areas}
            points={plan.preview.points}
            together={panel.together}
            onStagger={act.staggerAreas}
          />
        )}
        {isOneOf(clearingTools, tool) && (
          <SharedClearing
            tool={tool}
            areas={plan.shownPlan.areas}
            counts={plan.preview.areas}
            together={panel.together}
            onClear={act.clearAreas}
          />
        )}
        {tool === 'replant' && (
          <SharedReplanting empty={plan.emptyPlaces} together={panel.together} onReplant={act.replantPlaces} />
        )}
        {tool === 'summary' && (
          <BedSummary
            bed={bed}
            plan={plan}
            removeDisabled={areaTools.removeDisabled}
            onRemoveAll={act.removeAllAreas}
          />
        )}
        {tool === 'suggestions' && (
          <>
            <BedAreaScopeField
              id="bed-advice-area"
              areas={plan.areaPlan.areas}
              selectedId={selected?.id}
              onSelect={panel.selectArea}
            />
            <BedSuggestions advice={suggestions} />
          </>
        )}
        {tool === 'bed' && (
          <>
            <BedForm bed={bed} onSave={settings.saveDetails} renaming={settings.renaming} />
            {settings.position && (
              <GeometryForm
                id="bed-position"
                value={bed}
                container="garden"
                gridCm={GRID_SIZE_CM}
                onSave={settings.position}
              />
            )}
            <Hint>{settings.correctingRecord ? t('editor.bedHistoryHelp') : t('editor.bedSettingsHelp')}</Hint>
            {!settings.correctingRecord && (
              <>
                <div className="space-y-3">
                  <Button variant="secondary" onClick={settings.copy}>
                    {t('editor.copyBed')}
                  </Button>
                  <StatusText>{settings.copyMessage}</StatusText>
                </div>
                <Button variant="danger" onClick={settings.remove}>
                  {t('editor.deleteBed')}
                </Button>
              </>
            )}
          </>
        )}
      </fieldset>
    </InspectorPanel>
  );
}
