type Props = {
  /** 12 in the workspace header, 16 elsewhere. */
  size?: 12 | 16;
  /** Its colour, or its turn when open. */
  className?: string;
};

/** The arrow of a control that opens downwards: a select, a disclosure, a list. */
export function Chevron({ size = 16, className = '' }: Props) {
  return (
    <svg
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m4 6 4 4 4-4" />
    </svg>
  );
}
