/* Messages of the dialog that edits the languages of a catalogue entry. */

export const translationMessages = {
  'translation.refresh': 'Refresh translations',
  'translation.language': 'Language to edit',
  'translation.english': 'English',
  'translation.italian': 'Italian',
  'translation.name': 'Name',
  'translation.notes': 'Notes',
  'translation.watering': 'Watering notes',
  'translation.original': 'Original: {text}',
  'translation.fieldLanguage': '{field} — {language}',
  'translation.useOriginal': 'Use original text as fallback',
  'translation.reviewSource':
    'The original entry changed since this translation was saved. Review the text before saving.',
  'translation.readOnly': 'Catalogue administrators can edit these translations.',
  'translation.save': 'Save translations',
  'translation.permission': 'Only catalogue administrators can edit translations.',
  'translation.invalid': 'Check the language, fields and text lengths.',
  'translation.unavailable': 'Catalogue translations are not available yet.',
  'translation.editHint':
    'These are the original catalogue fields. Use the language button beside a text field to edit its English and Italian text.',
  'translation.sessionPreview': 'In this session: {value}',
  'translation.sessionPreviewEmpty': 'This field is blank in this session’s language.',
  'translation.languagesFor': 'Languages for {field}',
  'translation.dialog': 'Catalogue languages',
  'translation.saveFirst':
    'Save the original entry before editing its languages. Your other edits stay in the entry form.',
  'translation.sourceChanged':
    'Save or reload the original entry before editing its languages. This dialog uses the saved original text.',
  'translation.close': 'Close language editor',
  'translation.reloadDiscard': 'Reload languages and discard changes',
  'translation.dialogHelp':
    'Edit the English and Italian text for this entry. Both languages are saved together; the original entry stays unchanged.',
} as const;

export const italianTranslationMessages: Record<keyof typeof translationMessages, string> = {
  'translation.refresh': 'Aggiorna traduzioni',
  'translation.language': 'Lingua da modificare',
  'translation.english': 'Inglese',
  'translation.italian': 'Italiano',
  'translation.name': 'Nome',
  'translation.notes': 'Note',
  'translation.watering': 'Indicazioni di irrigazione',
  'translation.original': 'Originale: {text}',
  'translation.fieldLanguage': '{field} — {language}',
  'translation.useOriginal': 'Usa il testo originale',
  'translation.reviewSource':
    'La voce originale è cambiata dopo il salvataggio della traduzione. Controlla il testo prima di salvare.',
  'translation.readOnly': 'Gli amministratori del catalogo possono modificare queste traduzioni.',
  'translation.save': 'Salva traduzioni',
  'translation.permission': 'Solo gli amministratori del catalogo possono modificare le traduzioni.',
  'translation.invalid': 'Controlla la lingua, i campi e la lunghezza dei testi.',
  'translation.unavailable': 'Le traduzioni del catalogo non sono ancora disponibili.',
  'translation.editHint':
    'Questi sono i campi originali del catalogo. Usa il pulsante delle lingue accanto a un campo di testo per modificarlo in inglese e italiano.',
  'translation.sessionPreview': 'In questa sessione: {value}',
  'translation.sessionPreviewEmpty': 'Questo campo è vuoto nella lingua della sessione.',
  'translation.languagesFor': 'Lingue per {field}',
  'translation.dialog': 'Lingue del catalogo',
  'translation.saveFirst':
    'Memorizza la voce originale prima di modificarne le lingue. Le altre modifiche restano nel modulo della voce.',
  'translation.sourceChanged':
    'Memorizza o ricarica la voce originale prima di modificarne le lingue. Questa finestra usa il testo originale memorizzato.',
  'translation.close': 'Chiudi editor delle lingue',
  'translation.reloadDiscard': 'Ricarica le lingue e scarta le modifiche',
  'translation.dialogHelp':
    'Modifica i testi in inglese e italiano di questa voce. Le due lingue vengono memorizzate insieme; la voce originale resta invariata.',
};
