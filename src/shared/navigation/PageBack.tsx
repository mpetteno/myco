import { usePageBackAction } from '@/shared/navigation/pageBackContext';
import { useGuardedBack } from '@/shared/navigation/workspaceNavigationContext';
import { BackButton } from '@/shared/ui/BackButton';

type Props = {
  /** Where Back goes, as the header or the button names it. */
  label: string;
  onBack: () => void;
  disabled?: boolean;
  /** Of the page's Back actions shown at once, the highest wins; below 0 gives way to the page's own. */
  priority?: number;
};

/**
 * Back in the page's header when the page has one, else a button here. It asks first, as any move
 * away from a form with typed changes does.
 */
export function PageBack({ label, onBack, disabled = false, priority = 0 }: Props) {
  const back = useGuardedBack(onBack);
  const inHeader = usePageBackAction({ label, disabled, onClick: back }, priority);
  return inHeader ? null : <BackButton label={label} disabled={disabled} onClick={back} showLabel />;
}
