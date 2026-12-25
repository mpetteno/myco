type Props = {
  /** `mark` is the simple drawing, for the sizes of an icon; `full` is the whole logo, from about 48 px. */
  drawing: 'mark' | 'full';
  /** Its width and its height, in px. */
  size: number;
  /** Its place. */
  className?: string;
};

// Files of `public/`, served at the root. See docs/appearance.md, "Logo".
const files = { mark: '/favicon.svg', full: '/logo.svg' };

/** Myco's logo. A screen reader passes over it: the name is written beside it, or in the tab's title. */
export function Logo({ drawing, size, className = '' }: Props) {
  return (
    <img src={files[drawing]} alt="" width={size} height={size} draggable={false} className={`shrink-0 ${className}`} />
  );
}
