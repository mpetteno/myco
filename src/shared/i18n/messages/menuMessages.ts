/* Messages of the app menu. */

export const menuMessages = {
  'menu.lightMode': 'Switch to light mode',
  'menu.darkMode': 'Switch to dark mode',
  'menu.label': 'App menu',
  'menu.more': 'More',
  'menu.navigation': 'App navigation',
  'menu.title': 'Menu',
} as const;

export const italianMenuMessages: Record<keyof typeof menuMessages, string> = {
  'menu.lightMode': 'Passa al tema chiaro',
  'menu.darkMode': 'Passa al tema scuro',
  'menu.label': 'Menu dell’app',
  'menu.more': 'Altro',
  'menu.navigation': 'Navigazione dell’app',
  'menu.title': 'Menu',
};
