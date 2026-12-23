/* Messages of the words every area shares, such as Cancel, Try again and Loading. */

export const commonMessages = {
  'common.retry': 'Try again',
  'common.close': 'Close',
  'common.closeNamed': 'Close {name}',
  'common.back': 'Back',
  'common.today': 'Today',
  'common.date': 'Date',
  'common.cancel': 'Cancel',
  'common.backToGarden': 'Back to garden',
  'common.backToBed': 'Back to bed',
  'common.loading': 'Loading…',
} as const;

export const italianCommonMessages: Record<keyof typeof commonMessages, string> = {
  'common.retry': 'Riprova',
  'common.close': 'Chiudi',
  'common.closeNamed': 'Chiudi {name}',
  'common.back': 'Indietro',
  'common.today': 'Oggi',
  'common.date': 'Data',
  'common.cancel': 'Annulla',
  'common.backToGarden': 'Torna all’orto',
  'common.backToBed': 'Torna alla proda',
  'common.loading': 'Caricamento…',
};
