/* Messages of the prompt that asks about unsaved changes. */

export const leaveMessages = {
  'leave.title': 'Unsaved changes',
  'leave.help': 'Save your changes before leaving, or discard them.',
  'leave.save': 'Save and leave',
  'leave.discard': 'Discard and leave',
  'leave.stay': 'Stay',
  'leave.failed': 'Unable to leave. Check the form and save again, or stay to continue editing.',
  'leave.saveFailed': 'Your changes could not be saved. Stay to review them or try again.',
  'leave.signOutDraft': 'Save or discard your current form changes before signing out.',
} as const;

export const italianLeaveMessages: Record<keyof typeof leaveMessages, string> = {
  'leave.title': 'Modifiche non salvate',
  'leave.help': 'Salva le modifiche prima di uscire, oppure scartale.',
  'leave.save': 'Salva ed esci',
  'leave.discard': 'Scarta ed esci',
  'leave.stay': 'Resta',
  'leave.failed': 'Impossibile uscire. Controlla il modulo e salva di nuovo, oppure resta per continuare la modifica.',
  'leave.saveFailed': 'Impossibile salvare le modifiche. Resta per controllarle o riprova.',
  'leave.signOutDraft': 'Salva o scarta le modifiche al modulo prima di uscire dall’account.',
};
