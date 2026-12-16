import type { ComponentProps } from 'react';

import { CropEditor } from './CropEditor';

type Props = ComponentProps<typeof CropEditor>;

/**
 * The editor starts afresh for each crop and cultivar: nothing typed for one entry carries over
 * to another.
 */
export function CropGuidancePanel(props: Props) {
  return <CropEditor key={`${props.cropId}|${props.cultivarId ?? ''}`} {...props} />;
}
