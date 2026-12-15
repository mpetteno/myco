import type { ReactNode } from 'react';

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { Bed } from '@/domain/layout/bed';
import { BedInspectorPanel } from '@/features/layout-editor/bed/components/inspector/BedInspectorPanel';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { GardenRecap } from './GardenRecap';
import { GARDEN_SUMMARY_BUTTON_ID } from './GardenSummaryButton';

export function GardenSummaryPanel({
  garden,
  bed,
  onClose,
  afterCrops,
}: {
  garden: GardenDocument;
  bed?: Bed;
  onClose: () => void;
  afterCrops?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <BedInspectorPanel
      title={bed ? t('editor.namedSummary', { name: bed.name }) : t('editor.gardenSummary')}
      open
      phoneFull
      focusTarget={GARDEN_SUMMARY_BUTTON_ID}
      onClose={onClose}
    >
      <GardenRecap
        scope={bed ? 'bed' : 'garden'}
        afterCrops={afterCrops}
        garden={bed ? { ...garden, name: bed.name, dimensions: bed, beds: [bed] } : garden}
      />
    </BedInspectorPanel>
  );
}
