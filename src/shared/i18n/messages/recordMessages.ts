/*
 * Messages of the records of a garden: moving between them, correcting and deleting one, and what
 * refuses it.
 */

export const recordMessages = {
  'record.invalidDate': 'Choose a valid event date.',
  'record.invalidTitle': 'Enter a title of 1 to 120 characters.',
  'record.notesLimit': 'Keep event notes within 2000 characters.',
  'record.bedConflict':
    'This bed conflicts with recorded history. Record the actual garden layout or correct its history before completing the activity.',
  'record.invalid': 'Check the event date, title, notes and historical layout.',
  'record.correct': 'Correct record',
  'record.correcting': 'Correcting record · {date}',
  'record.cancelCorrection': 'Cancel correction',
  'record.linkRemoved': 'The linked history record was removed.',
  'record.previous': 'Previous record',
  'record.next': 'Next record',
  'record.missingBed': '{name} is no longer in the recorded layout.',
  'record.delete': 'Delete history record',
  'record.deleteHelp':
    'Delete this completed record? Later records and drafts keep their contents. The previous record, without its photos, remains available for recovery in the database.',
  'record.doneOn': 'Recorded done · {date}',
  'record.saveCorrection': 'Save correction',
  'record.correctHelp': 'This corrects only this record. Later records and drafts keep their own contents.',
  'record.reload': 'Reload version',
  'record.invalidLayout': 'This history event contains an unsupported or invalid layout.',
  'record.correctionBedConflict':
    'This bed conflicts with the recorded garden on that date. Start a new draft from the intended calendar date and check its position and size.',
} as const;

export const italianRecordMessages: Record<keyof typeof recordMessages, string> = {
  'record.invalidDate': 'Scegli una data valida per l’evento.',
  'record.invalidTitle': 'Inserisci un titolo da 1 a 120 caratteri.',
  'record.notesLimit': 'Le note possono contenere al massimo 2.000 caratteri.',
  'record.bedConflict':
    'La proda è in conflitto con la cronologia. Registra la disposizione effettiva dell’orto o correggi la cronologia prima di completare l’attività.',
  'record.invalid': 'Controlla data, titolo, note e disposizione storica dell’evento.',
  'record.correct': 'Correggi registrazione',
  'record.correcting': 'Correzione della registrazione · {date}',
  'record.cancelCorrection': 'Annulla correzione',
  'record.linkRemoved': 'La registrazione collegata è stata eliminata.',
  'record.previous': 'Registrazione precedente',
  'record.next': 'Registrazione successiva',
  'record.missingBed': '{name} non è più nella disposizione registrata.',
  'record.delete': 'Elimina registrazione',
  'record.deleteHelp':
    'Eliminare questa registrazione? Le registrazioni successive e le bozze manterranno i propri contenuti. I dati precedenti, tranne le foto, restano recuperabili nel database.',
  'record.doneOn': 'Eseguito · {date}',
  'record.saveCorrection': 'Salva correzione',
  'record.correctHelp':
    'La correzione riguarda solo questa registrazione. Le registrazioni successive e le bozze restano indipendenti.',
  'record.reload': 'Ricarica versione',
  'record.invalidLayout': 'Questa registrazione contiene una disposizione non supportata o non valida.',
  'record.correctionBedConflict':
    'La proda è in conflitto con l’orto registrato in quella data. Apri una nuova bozza dalla data desiderata e controlla posizione e dimensioni.',
};
