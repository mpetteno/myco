import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { ErrorText } from '@/shared/ui/ErrorText';
import { StatusText } from '@/shared/ui/StatusText';

type Props = {
  /** Why the plan is not saved, when it belongs to no field. */
  reasons: readonly string[];
  /** What a copy or paste left to say. */
  message: string;
};

/**
 * On a phone the panel covers the drawing and the notice over it, so the panel says the same. It
 * stays in view while the fields scroll.
 */
export function PhoneBedNotice({ reasons, message }: Props) {
  const phoneLayout = usePhoneLayout();
  if (!phoneLayout) return null;
  const shown = reasons.length > 0 || !!message;
  return (
    <div
      className={
        shown
          ? 'sticky top-0 z-10 space-y-1 rounded-lg border border-stone-300 bg-white px-3 py-2 shadow-sm dark:border-stone-700 dark:bg-stone-900'
          : undefined
      }
    >
      <ErrorText role="status">{reasons.join(' ')}</ErrorText>
      <StatusText>{message}</StatusText>
    </div>
  );
}
