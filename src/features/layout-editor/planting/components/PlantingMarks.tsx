import { Shape } from 'react-konva';

import { drawPlantingMarks } from '@/features/layout-editor/planting/utils/plantingMarksDrawing';
import type { PlantingMarksDrawing } from '@/features/layout-editor/planting/utils/plantingMarksDrawing';

export function PlantingMarks(marks: PlantingMarksDrawing) {
  return <Shape listening={false} sceneFunc={(context) => drawPlantingMarks(context, marks)} />;
}
