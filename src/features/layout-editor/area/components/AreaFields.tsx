import { useState } from 'react';

import { areaKinds, areaPurposes } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { GRID_SIZE_CM } from '@/domain/layout/garden';
import { patternComponents } from '@/domain/layout/rowPattern';
import type { BedCatalogues, BedPlanActions, BedPlanView } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { RowPatternFields } from '@/features/layout-editor/planting/components/RowPatternFields';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { GeometryForm } from '@/shared/ui/GeometryForm';
import { SelectField } from '@/shared/ui/SelectField';

import { AreaConversionSheet } from './AreaConversionSheet';
import type { AreaConversion } from './AreaConversionSheet';
import { AreaMulchLayers } from './AreaMulchLayers';
import { BroadcastFields } from './BroadcastFields';

type Props = { bed: Bed; plan: BedPlanView; catalogues: BedCatalogues; act: BedPlanActions };

/** The selected area's fields: what it is for, how it is planted, its mulch and its place in the bed. */
export function AreaFields({ bed, plan, catalogues, act }: Props) {
  const { t } = useI18n();
  const area = plan.selected;
  const [conversion, setConversion] = useState<AreaConversion | null>(null),
    [keptComponentId, setKeptComponentId] = useState('');
  if (!area) return null;
  const mixed = area.kind === 'rows' && area.pattern.kind !== 'single';
  const components = area.kind === 'rows' ? patternComponents(area.pattern) : [];
  const requestConversion = (next: AreaConversion) => {
    setKeptComponentId(components[0]?.id ?? '');
    setConversion(next);
  };
  return (
    <div className="space-y-4">
      <SelectField
        id="area-purpose"
        label={t('editor.purpose')}
        value={area.purpose}
        values={areaPurposes}
        onChoose={(purpose) => {
          if (mixed && purpose === 'green_manure') requestConversion('green_manure');
          else act.changePurpose(purpose);
        }}
      >
        <option value="crop">{t('editor.harvestCrop')}</option>
        <option value="green_manure">{t('editor.greenManure')}</option>
      </SelectField>
      {area.purpose === 'crop' && (
        <SelectField
          id="area-kind"
          label={t('editor.plantingMethod')}
          value={area.kind === 'unplanted' ? '' : area.kind}
          values={areaKinds}
          onChoose={(kind) => {
            if (mixed && kind === 'broadcast') requestConversion('broadcast');
            else act.changeKind(kind);
          }}
        >
          {area.kind === 'unplanted' && (
            <option value="" disabled>
              {t('editor.choosePlantingMethod')}
            </option>
          )}
          <option value="rows">{t('editor.plantRows')}</option>
          <option value="broadcast">{t('editor.broadcast')}</option>
        </SelectField>
      )}
      {area.kind === 'rows' && catalogues.catalogue && (
        <RowPatternFields
          key={`pattern:${area.id}`}
          area={area}
          bed={bed}
          plan={plan}
          catalogue={catalogues.catalogue}
          act={act}
        />
      )}
      {area.kind === 'broadcast' && <BroadcastFields area={area} catalogues={catalogues} act={act} />}
      {conversion && (
        <AreaConversionSheet
          conversion={conversion}
          components={components}
          keptComponentId={keptComponentId}
          onKeep={setKeptComponentId}
          onConfirm={() => {
            if (conversion === 'broadcast') act.changeKind('broadcast', 'crop', keptComponentId);
            else act.changePurpose('green_manure');
            setConversion(null);
          }}
          onClose={() => setConversion(null)}
        />
      )}
      <AreaMulchLayers area={area} catalogue={catalogues.mulch} loading={catalogues.loading} actions={act.mulch} />
      <GeometryForm
        key={area.id}
        id="area-bounds"
        container="bed"
        gridCm={GRID_SIZE_CM}
        size
        value={area}
        onSave={(next) => act.setAreaBounds(area.id, next)}
      />
    </div>
  );
}
