import type { SuggestionReason } from '@/domain/advice/suggestionReasons';
import { useAdviceText } from '@/features/advice/hooks/useAdviceText';
import { warningText } from '@/shared/ui/classNames';
import { keyedByText } from '@/shared/ui/listKeys';

export function AdviceReasons({ items }: { items: readonly SuggestionReason[] }) {
  const { reason } = useAdviceText();
  if (!items.length) return null;
  return (
    <ul className="list-disc space-y-1 pl-4 text-xs">
      {keyedByText(items, JSON.stringify).map(({ key, item }) => (
        <li key={key} className={item.caution ? warningText : ''}>
          {reason(item)}
        </li>
      ))}
    </ul>
  );
}
