/*
 * How the crop of a row area is planted, in words: its rows, the distances between them and
 * between its plants, and what is left to the edges of the area, all as the plan draws them.
 */

import { areaMeasurements } from '@/domain/layout/areaMeasurements';
import type { PatternRowArea } from '@/domain/layout/areaPlan';
import { cropLetter } from '@/domain/layout/cropLetter';
import { rowFrame } from '@/domain/layout/geometry';
import type { PlanPreview } from '@/domain/layout/planPreview';
import type { PatternPoint } from '@/domain/layout/planPreviewRows';
import type { InRowSequence } from '@/domain/layout/rowPattern';
import type { I18n, TranslationKey } from '@/shared/i18n/i18n';
import { formatLength, formatLengthRange } from '@/shared/units/length';

// How the work words each way of repeating crops along a row.
const sequencePhrases = {
  repeat: 'work.sequence.repeat',
  shifted: 'work.sequence.shifted',
  mirrored: 'work.sequence.mirrored',
} as const satisfies Record<InRowSequence, TranslationKey>;

/** The rows, the distances and the place in the pattern of the crop at `index` of `area`, as sentences. Empty when the plan cannot draw them. */
export function plantingLayout(area: PatternRowArea, index: number, preview: PlanPreview, i18n: I18n): string {
  const component = preview.areas.get(area.id)?.components[index];
  const points = (preview.areas.get(area.id)?.points ?? []).filter(
    (point) => point.componentId === component?.componentId,
  );
  if (!points.length) return '';
  const { t } = i18n;
  const rows = new Set(points.map((point) => point.rowIndex)).size;
  const measured = areaMeasurements(area, preview);
  const between = (ids: readonly string[]) =>
    Math.min(...measured.filter(({ id }) => ids.includes(id)).map(({ distanceCm }) => distanceCm));
  const rowGap = gapText(rowGaps(area, points), i18n.locale);
  const plantGap = gapText(plantGaps(area, points), i18n.locale);
  const edges = {
    rows: distance(between(['row-start', 'row-end']), i18n.locale),
    plants: distance(between(['plant-start', 'plant-end']), i18n.locale),
  };
  const parts = [
    points.length > 1 && (rows === 1 ? t('work.oneRow') : t('work.rows', { count: rows, distance: rowGap })),
    plantGap && t('work.plantGap', { distance: plantGap }),
    edges.rows === edges.plants
      ? t('work.edge', { distance: edges.rows })
      : t(points.length > 1 ? 'work.edges' : 'work.onePlantEdges', edges),
  ].filter(Boolean);
  return [capitalized(parts.join(', ')), patternText(area.pattern, index, i18n)].filter(Boolean).join('. ');
}

// Which of the area's crops it is: the letter it has in the editor, and how the sequence of a row goes on.
function patternText(pattern: PatternRowArea['pattern'], index: number, { t }: I18n): string {
  if (pattern.kind === 'single') return '';
  const letter = cropLetter(index);
  return pattern.kind === 'alternating'
    ? t('work.rowEntry', { letter })
    : t('work.inRowEntry', { letter, sequence: t(sequencePhrases[pattern.sequence]) });
}

// The distances between the rows of one crop, over those of the other crops between them.
function rowGaps(area: PatternRowArea, points: readonly PatternPoint[]): number[] {
  const { alongWidth } = rowFrame(area);
  return gapsBetween([
    ...new Map(points.map((point) => [point.rowIndex, alongWidth ? point.yCm : point.xCm])).values(),
  ]);
}

// The distances between neighbouring plants of one crop in each row.
function plantGaps(area: PatternRowArea, points: readonly PatternPoint[]): number[] {
  const { alongWidth } = rowFrame(area);
  const rows = new Map<number, number[]>();
  for (const point of points)
    rows.set(point.rowIndex, [...(rows.get(point.rowIndex) ?? []), alongWidth ? point.xCm : point.yCm]);
  return [...rows.values()].flatMap(gapsBetween);
}

function gapsBetween(places: readonly number[]): number[] {
  const sorted = [...places].sort((a, b) => a - b);
  return sorted.slice(1).map((place, index) => place - sorted[index]);
}

// One distance when they are alike to the centimetre, else the smallest and the largest.
function gapText(gaps: readonly number[], locale: string): string {
  if (!gaps.length) return '';
  const [smallest, largest] = [Math.round(Math.min(...gaps)), Math.round(Math.max(...gaps))];
  return largest - smallest > 1 ? formatLengthRange(smallest, largest, locale) : distance(smallest, locale);
}

const distance = (cm: number, locale: string) => formatLength(Math.round(cm), locale);

const capitalized = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);
