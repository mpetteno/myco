/* Messages of the app menu. */

export const menuMessages = {
  'menu.lightMode': 'Switch to light mode',
  'menu.darkMode': 'Switch to dark mode',
  'menu.navigation': 'App navigation',
  'menu.title': 'Menu',
} as const;

export const italianMenuMessages: Record<keyof typeof menuMessages, string> = {
  'menu.lightMode': 'Passa al tema chiaro',
  'menu.darkMode': 'Passa al tema scuro',
  'menu.navigation': 'Navigazione dell’app',
  'menu.title': 'Menu',
};
