import { useEffect, useRef } from 'react';

import type { Bed } from '@/domain/layout/bed';
import { GRID_SIZE_CM } from '@/domain/layout/garden';
import { AdviceTabs } from '@/features/advice/components/AdviceTabs';
import { BedSuggestions } from '@/features/advice/components/BedSuggestions';
import { UpcomingWork } from '@/features/advice/components/UpcomingWork';
import type { BedAdvice } from '@/features/advice/types/bedAdvice';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { AreaFields } from '@/features/layout-editor/area/components/AreaFields';
import type { BedCatalogues, BedPlanActions, BedPlanView } from '@/features/layout-editor/bed/hooks/useBedEditor';
import type { BedAreaTools, BedInspectorPanel, BedSettingsTool } from '@/features/layout-editor/bed/hooks/useBedPage';
import { bedPlanReasons } from '@/features/layout-editor/bed/utils/bedPlanReasons';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { useFieldPrefix } from '@/shared/ui/FieldScope';
import { focusFirstInvalid } from '@/shared/ui/focusFirstInvalid';
import { GeometryForm } from '@/shared/ui/GeometryForm';
import { Hint } from '@/shared/ui/Hint';

import { BedAreaControls } from './BedAreaControls';
import { BedAreaScopeField } from './BedAreaScopeField';
import { BedForm } from './BedForm';
import { BedSummary } from './BedSummary';
import { InspectorPanel } from './InspectorPanel';
import { PhoneBedNotice } from './PhoneBedNotice';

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

/** The bed editor's inspector: the selected area, the summary, advice, or the bed's settings. */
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
  const { tool, planning } = panel;
  const { t } = useI18n();
  const prefix = useFieldPrefix();
  const display = useCatalogueText();
  const { selected } = plan;
  // Keep editing takes to the value to correct, once its area's fields are drawn.
  const fields = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (panel.corrections) focusFirstInvalid(fields.current);
  }, [panel.corrections]);
  // The work the advice plans for, on this bed and its selected area.
  const bedArea = { bedId: bed.id, areaId: selected?.id };
  const focusTarget = tool === 'area' ? 'bed-area-canvas' : `bed-tool-${tool}`;
  const titles = {
    area: t('editor.areas'),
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
      <PhoneBedNotice reasons={bedPlanReasons(plan)} message={panel.message} />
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
            {planning && <AdviceTabs view={panel.adviceView} onChange={panel.showAdviceView} />}
            <BedAreaScopeField
              id="bed-advice-area"
              areas={plan.areaPlan.areas}
              selectedId={selected?.id}
              onSelect={panel.selectArea}
            />
            {planning && panel.adviceView === 'upcoming' ? (
              <UpcomingWork {...planning} recordsRevision={panel.recordsRevision ?? ''} bedArea={bedArea} />
            ) : (
              <BedSuggestions advice={suggestions} />
            )}
          </>
        )}
        {tool === 'bed' && (
          <>
            <BedForm bed={bed} onSave={settings.saveDetails} />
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
                  <p role="status" className="text-sm empty:hidden">
                    {settings.copyMessage}
                  </p>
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
