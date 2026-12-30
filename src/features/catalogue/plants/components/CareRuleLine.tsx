import { Button } from '@/shared/ui/Button';

type Props = {
  text: string;
  /** What the button says, and what it says to a screen reader, which names the rule. */
  action: string;
  actionLabel: string;
  disabled: boolean;
  onAction: () => void;
};

/** A care rule that is left out, or that the save takes away, in one line with the way back. */
export function CareRuleLine({ text, action, actionLabel, disabled, onAction }: Props) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span>{text}</span>
      <Button type="button" variant="link" disabled={disabled} aria-label={actionLabel} onClick={onAction}>
        {action}
      </Button>
    </div>
  );
}
