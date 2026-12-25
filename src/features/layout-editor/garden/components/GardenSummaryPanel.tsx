import type { ReactNode } from 'react';

import { bedAsGarden } from '@/domain/gardens/gardenDocument';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { Bed } from '@/domain/layout/bed';
import { InspectorPanel } from '@/features/layout-editor/bed/components/inspector/InspectorPanel';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { GardenSummary } from './GardenSummary';
import { GARDEN_SUMMARY_BUTTON_ID } from './GardenSummaryButton';

export function GardenSummaryPanel({
  garden,
  bed,
  onClose,
  afterCrops,
  actions,
}: {
  garden: GardenDocument;
  bed?: Bed;
  onClose: () => void;
  afterCrops?: ReactNode;
  /** What can be done with the bed or garden summarised, above its summary. */
  actions?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <InspectorPanel
      title={bed ? t('editor.namedSummary', { name: bed.name }) : t('editor.gardenSummary')}
      open
      focusTarget={GARDEN_SUMMARY_BUTTON_ID}
      onClose={onClose}
    >
      {actions}
      <GardenSummary
        scope={bed ? 'bed' : 'garden'}
        afterCrops={afterCrops}
        garden={bed ? bedAsGarden(garden, bed) : garden}
      />
    </InspectorPanel>
  );
}
