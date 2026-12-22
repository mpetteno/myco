import type { ComponentProps } from 'react';

import { plantSelectionKey } from '@/domain/layout/plantingPlan';

import { CropEditor } from './CropEditor';

type Props = ComponentProps<typeof CropEditor>;

/**
 * The editor starts afresh for each crop and cultivar: nothing typed for one entry carries over
 * to another.
 */
export function CropGuidancePanel(props: Props) {
  return <CropEditor key={plantSelectionKey({ id: props.cropId, cultivarId: props.cultivarId })} {...props} />;
}
