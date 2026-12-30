/* Messages of the app menu. */

export const menuMessages = {
  'menu.lightMode': 'Switch to light mode',
  'menu.darkMode': 'Switch to dark mode',
  'menu.navigation': 'App navigation',
  'menu.title': 'Menu',
  'menu.theme': 'Theme',
  'menu.themeLight': 'Light',
  'menu.themeDark': 'Dark',
  'menu.themeDevice': 'Same as device',
  'menu.todaysWork': 'Today’s work',
  'menu.todaysWorkNone': 'Nothing is planned for today and nothing is overdue.',
  'menu.todaysWorkUnread': 'The activities could not be read.',
} as const;

export const italianMenuMessages: Record<keyof typeof menuMessages, string> = {
  'menu.lightMode': 'Passa al tema chiaro',
  'menu.darkMode': 'Passa al tema scuro',
  'menu.navigation': 'Navigazione dell’app',
  'menu.title': 'Menu',
  'menu.theme': 'Tema',
  'menu.themeLight': 'Chiaro',
  'menu.themeDark': 'Scuro',
  'menu.themeDevice': 'Come il dispositivo',
  'menu.todaysWork': 'Lavori di oggi',
  'menu.todaysWorkNone': 'Nessun lavoro in programma per oggi e nessuno in ritardo.',
  'menu.todaysWorkUnread': 'Non è stato possibile leggere le attività.',
};
