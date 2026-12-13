import { useTheme } from '@/shared/theme/useTheme';

export function useDarkMode() {
  return useTheme().theme === 'dark';
}
