/* Messages of the feed that calendar apps subscribe to. */

export const calendarSyncMessages = {
  'calendarSync.title': 'Calendar sync',
  'calendarSync.summary':
    'Choose which activities from {garden} to show in your read-only calendar. Google and Apple pick up changes on their own refresh schedules.',
  'calendarSync.privacy': 'Anyone with the subscription link can see the selected activity titles and dates.',
  'calendarSync.enable': 'Enable sync',
  'calendarSync.save': 'Save sync settings',
  'calendarSync.saved': 'Sync settings saved.',
  'calendarSync.clearTypes': 'Clear activity types',
  'calendarSync.selectTypes': 'Select all activity types',
  'calendarSync.copy': 'Copy subscription link',
  'calendarSync.link': 'Subscription link',
  'calendarSync.copied': 'Subscription link copied.',
  'calendarSync.reset': 'Reset link',
  'calendarSync.disable': 'Disable sync',
  'calendarSync.resetting': 'Resetting…',
  'calendarSync.disabling': 'Disabling…',
  'calendarSync.confirmReset':
    'The current link will stop working. Subscribe again with the new link. Calendar apps may keep events they already fetched.',
  'calendarSync.confirmDisable':
    'The current link will stop working. Calendar apps may keep events they already fetched.',
  'calendarSync.google':
    'In Google Calendar on desktop, open Other calendars, choose Add other calendars → From URL, and paste the link.',
  'calendarSync.apple':
    'In Apple Calendar, choose Add Subscription Calendar on iPhone or iPad, or File → New Calendar Subscription on Mac, and paste the link. Choose iCloud to see it across your devices.',
  'calendarSync.error': 'Could not load or update this subscription. Reload the settings to check the current status.',
  'calendarSync.reload': 'Reload sync settings',
  'calendarSync.changed': 'This feed changed after it was loaded. It now shows as it is.',
} as const;

export const italianCalendarSyncMessages: Record<keyof typeof calendarSyncMessages, string> = {
  'calendarSync.title': 'Sincronizzazione calendario',
  'calendarSync.summary':
    'Scegli quali attività di {garden} mostrare nel calendario di sola lettura. Google e Apple applicano le modifiche secondo la propria frequenza di aggiornamento.',
  'calendarSync.privacy':
    'Chiunque abbia il link di iscrizione può vedere i titoli e le date delle attività selezionate.',
  'calendarSync.enable': 'Attiva sincronizzazione',
  'calendarSync.save': 'Salva impostazioni',
  'calendarSync.saved': 'Impostazioni salvate.',
  'calendarSync.clearTypes': 'Deseleziona i tipi di attività',
  'calendarSync.selectTypes': 'Seleziona tutti i tipi di attività',
  'calendarSync.copy': 'Copia link di iscrizione',
  'calendarSync.link': 'Link di iscrizione',
  'calendarSync.copied': 'Link di iscrizione copiato.',
  'calendarSync.reset': 'Genera nuovo link',
  'calendarSync.disable': 'Disattiva sincronizzazione',
  'calendarSync.resetting': 'Generazione…',
  'calendarSync.disabling': 'Disattivazione…',
  'calendarSync.confirmReset':
    'Il link attuale smetterà di funzionare. Iscriviti di nuovo con il nuovo link. Le app di calendario potrebbero conservare gli eventi già scaricati.',
  'calendarSync.confirmDisable':
    'Il link attuale smetterà di funzionare. Le app di calendario potrebbero conservare gli eventi già scaricati.',
  'calendarSync.google':
    'In Google Calendar su computer, apri Altri calendari, scegli Aggiungi altri calendari → Da URL e incolla il link.',
  'calendarSync.apple':
    'In Calendario di Apple, scegli Aggiungi calendario con iscrizione su iPhone o iPad, oppure File → Nuova iscrizione a calendario sul Mac, e incolla il link. Scegli iCloud per vederlo sui tuoi dispositivi.',
  'calendarSync.error':
    'Impossibile caricare o aggiornare questa iscrizione. Ricarica le impostazioni per controllare lo stato attuale.',
  'calendarSync.reload': 'Ricarica impostazioni',
  'calendarSync.changed': 'Questa iscrizione è cambiata dopo essere stata caricata. Ora è mostrata com’è.',
};
