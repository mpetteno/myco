/* Messages of the failures any request can meet. */

export const errorMessages = {
  'error.offline': 'Could not connect. Check your connection and try again.',
  'error.offlineEditsKept': 'Could not connect. Check your connection and try again. Your edits are still here.',
  'error.conflict': 'Someone changed this. Reload and try again.',
  'error.accessRemoved': 'This is no longer available, or your access to the garden was removed.',
  'error.unknown': 'Something went wrong. Try again.',
} as const;

export const italianErrorMessages: Record<keyof typeof errorMessages, string> = {
  'error.offline': 'Connessione non riuscita. Controlla la connessione e riprova.',
  'error.offlineEditsKept':
    'Connessione non riuscita. Controlla la connessione e riprova. Le modifiche sono ancora qui.',
  'error.conflict': 'Qualcuno ha modificato questo elemento. Ricarica e riprova.',
  'error.accessRemoved': 'Non è più disponibile oppure il tuo accesso all’orto è stato rimosso.',
  'error.unknown': 'Qualcosa è andato storto. Riprova.',
};
