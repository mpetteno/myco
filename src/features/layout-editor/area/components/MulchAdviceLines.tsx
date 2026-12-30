import { keyedByText } from '@/shared/ui/listKeys';

/** What the catalogue advises on mulching the crops of some areas, a line each, for a place that is already a line of text. */
export function MulchAdviceLines({ lines }: { lines: readonly string[] }) {
  return keyedByText(lines, (line) => line).map(({ key, item }) => (
    <span key={key} className="block">
      {item}
    </span>
  ));
}
