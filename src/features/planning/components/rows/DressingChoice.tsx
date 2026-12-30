import { Button } from '@/shared/ui/Button';

type Props = {
  label: string;
  detail?: string;
  /** It is the way chosen for its group: the button is pressed. */
  chosen: boolean;
  disabled?: boolean;
  onChoose: () => void;
};

/** One way to feed a group of areas, with what it takes. */
export function DressingChoice({ label, detail, chosen, disabled, onChoose }: Props) {
  return (
    <Button
      type="button"
      variant="secondary"
      className="flex flex-wrap justify-between gap-x-3 text-start"
      aria-pressed={chosen}
      disabled={disabled}
      onClick={() => {
        if (!chosen) onChoose();
      }}
    >
      <span>{label}</span>
      {detail && <span>{detail}</span>}
    </Button>
  );
}
