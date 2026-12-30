import { IconButton } from './IconButton';

type Props = {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  /** Writes the label beside the arrow. Without it the label is the accessible name and the tooltip only. */
  showLabel?: boolean;
};

export function BackButton({ label, onClick, disabled = false, showLabel = false }: Props) {
  return (
    <IconButton label={label} showLabel={showLabel} disabled={disabled} onClick={onClick}>
      <svg
        aria-hidden="true"
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m15 18-6-6 6-6" />
      </svg>
    </IconButton>
  );
}
