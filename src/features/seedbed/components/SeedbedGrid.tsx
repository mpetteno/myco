import { seedbedGridLine } from '@/shared/theme/canvasPalette';

type GridRun = { row: number; column: number; width: number; height: number };

export function SeedbedGrid({ linked, manual }: { linked: number; manual: number }) {
  const total = linked + manual;
  const columns = Math.ceil(Math.sqrt(total));
  const rows = Math.ceil(total / columns);
  const cell = Math.min(12, 216 / columns);
  const gridLines = `linear-gradient(to right, transparent 90%, ${seedbedGridLine} 90%), linear-gradient(to bottom, transparent 90%, ${seedbedGridLine} 90%)`;
  // Paint complete runs of cells with a repeating background so large totals need only a few elements.
  const ranges = [
    { start: 0, end: linked, color: 'bg-green-600 dark:bg-green-500' },
    { start: linked, end: total, color: 'bg-amber-500' },
  ];
  return (
    <div
      aria-hidden="true"
      data-linked-cells={linked}
      data-manual-cells={manual}
      className="relative overflow-hidden rounded-sm bg-stone-100 ring-1 ring-stone-200 dark:bg-stone-800 dark:ring-stone-700"
      style={{ width: columns * cell, height: rows * cell }}
    >
      {ranges.flatMap(({ start, end, color }) =>
        gridRuns(start, end, columns).map((run) => (
          <div
            key={`${run.row}:${run.column}`}
            className={`absolute ${color}`}
            style={{
              top: run.row * cell,
              left: run.column * cell,
              width: run.width * cell,
              height: run.height * cell,
              backgroundImage: gridLines,
              backgroundSize: `${cell}px ${cell}px`,
            }}
          />
        )),
      )}
    </div>
  );
}

function gridRuns(start: number, end: number, columns: number): GridRun[] {
  const runs: GridRun[] = [];
  if (start >= end) return runs;
  const column = start % columns;
  if (column) {
    const width = Math.min(end - start, columns - column);
    runs.push({ row: Math.floor(start / columns), column, width, height: 1 });
    start += width;
  }
  const wholeRows = Math.floor((end - start) / columns);
  if (wholeRows) {
    runs.push({ row: start / columns, column: 0, width: columns, height: wholeRows });
    start += wholeRows * columns;
  }
  if (start < end) runs.push({ row: start / columns, column: 0, width: end - start, height: 1 });
  return runs;
}
