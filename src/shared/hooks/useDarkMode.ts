/*
 * Whether the dark theme is on, for code that chooses a colour itself: the canvas drawings and
 * the crop colours. A Tailwind `dark:` class needs no hook. See docs/appearance.md.
 */

import { useTheme } from '@/shared/theme/useTheme';

export function useDarkMode(): boolean {
  return useTheme().theme === 'dark';
}
