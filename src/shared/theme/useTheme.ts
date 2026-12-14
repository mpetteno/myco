import { useSyncExternalStore } from 'react';

import type { Theme } from './theme';
import { getTheme, subscribeTheme, toggleTheme } from './theme';

export function useTheme(): { theme: Theme; toggleTheme: () => void } {
  const theme = useSyncExternalStore(subscribeTheme, getTheme);
  return { theme, toggleTheme };
}
