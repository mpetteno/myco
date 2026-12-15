import { useState } from 'react';

import type { AreaKind, AreaPurpose } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { GRID_SIZE_CM } from '@/domain/layout/garden';
import { patternComponents } from '@/domain/layout/rowPattern';
import type { BedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { RowPatternFields } from '@/features/layout-editor/planting/components/RowPatternFields';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { GeometryForm } from '@/shared/ui/GeometryForm';
import { SelectField } from '@/shared/ui/SelectField';

import { AreaConversionSheet } from './AreaConversionSheet';
import type { AreaConversion } from './AreaConversionSheet';
import { AreaMulchLayers } from './AreaMulchLayers';
import { BroadcastFields } from './BroadcastFields';

export function AreaFields({ bed, editor }: { bed: Bed; editor: BedEditor }) {
  const { t } = useI18n();
  const { draft } = editor,
    area = draft.selected;
  const [conversion, setConversion] = useState<AreaConversion | null>(null),
    [retained, setRetained] = useState('');
  if (!area) return null;
  const mixed = area.kind === 'rows' && area.pattern.kind !== 'single';
  const entries = area.kind === 'rows' ? patternComponents(area.pattern) : [];
  const requestConversion = (next: AreaConversion) => {
    setRetained(entries[0]?.id ?? '');
    setConversion(next);
  };
  return (
    <div className="space-y-4">
      <SelectField
        id="area-purpose"
        label={t('editor.purpose')}
        value={area.purpose}
        onChange={(event) => {
          const purpose = event.target.value as AreaPurpose;
          if (mixed && purpose === 'green_manure') requestConversion('green_manure');
          else draft.changePurpose(purpose);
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
          onChange={(event) => {
            const kind = event.target.value as AreaKind;
            if (mixed && kind === 'broadcast') requestConversion('broadcast');
            else draft.changeKind(kind);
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
      {area.kind === 'rows' && draft.catalogue && (
        <RowPatternFields key={`pattern:${area.id}`} area={area} bed={bed} editor={editor} />
      )}
      {area.kind === 'broadcast' && <BroadcastFields area={area} editor={editor} />}
      {conversion && (
        <AreaConversionSheet
          conversion={conversion}
          entries={entries}
          retained={retained}
          onRetain={setRetained}
          onConfirm={() => {
            if (conversion === 'broadcast') draft.changeKind('broadcast', 'crop', retained);
            else draft.changePurpose('green_manure');
            setConversion(null);
          }}
          onClose={() => setConversion(null)}
        />
      )}
      <AreaMulchLayers editor={editor} />
      <GeometryForm
        key={area.id}
        id="area-bounds"
        container="bed"
        gridCm={GRID_SIZE_CM}
        size
        value={area}
        onSave={(next) => draft.bounds(area.id, next)}
      />
    </div>
  );
}
