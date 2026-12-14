import { useTheme } from '@/shared/theme/useTheme';

export function useDarkMode(): boolean {
  return useTheme().theme === 'dark';
}
