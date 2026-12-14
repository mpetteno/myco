/*
 * Messages of the Account panel, the app menu and the dialog that edits the languages of a
 * catalogue entry. Each key has English and Italian.
 */

export const languageMessages = {
  'language.setting': 'Interface language',
  'language.system': 'Use browser language',
  'language.help':
    'Saved to your account and used on your other devices. Catalogue text follows this language when a translation is available.',
  'language.failed': 'Could not save your language. Your previous preference is still selected. Try again.',
  'language.signedIn': 'Signed in as',
  'language.signOutHelp': 'Your gardens stay saved when you sign out. Pending changes are saved before signing out.',
  'language.signOut': 'Sign out',
  'language.account': 'Account',
  'language.menu': 'App menu',
  'language.helpTitle': 'How to use Myco',
  'language.helpAction': 'Help',
  'language.languagesFor': 'Languages for {field}',
  'language.dialog': 'Catalogue languages',
  'language.saveFirst':
    'Save the original entry before editing its languages. Your other edits stay in the entry form.',
  'language.sourceChanged':
    'Save or reload the original entry before editing its languages. This dialog uses the saved original text.',
  'language.close': 'Close language editor',
  'language.reloadDiscard': 'Reload languages and discard changes',
  'language.dialogHelp':
    'Edit the English and Italian text for this entry. Both languages are saved together; the original entry stays unchanged.',
} as const;

export const italianLanguageMessages: Record<keyof typeof languageMessages, string> = {
  'language.setting': 'Lingua dell’interfaccia',
  'language.system': 'Usa la lingua del browser',
  'language.help':
    'Memorizzata nel tuo account e usata sugli altri dispositivi. Il catalogo segue questa lingua quando è disponibile una traduzione.',
  'language.failed': 'Impossibile memorizzare la lingua. La preferenza precedente è ancora selezionata. Riprova.',
  'language.signedIn': 'Accesso effettuato come',
  'language.signOutHelp':
    'Gli orti restano memorizzati quando esci. Le modifiche in attesa vengono memorizzate prima dell’uscita.',
  'language.signOut': 'Esci',
  'language.account': 'Account',
  'language.menu': 'Menu dell’app',
  'language.helpTitle': 'Come usare Myco',
  'language.helpAction': 'Guida',
  'language.languagesFor': 'Lingue per {field}',
  'language.dialog': 'Lingue del catalogo',
  'language.saveFirst':
    'Memorizza la voce originale prima di modificarne le lingue. Le altre modifiche restano nel modulo della voce.',
  'language.sourceChanged':
    'Memorizza o ricarica la voce originale prima di modificarne le lingue. Questa finestra usa il testo originale memorizzato.',
  'language.close': 'Chiudi editor delle lingue',
  'language.reloadDiscard': 'Ricarica le lingue e scarta le modifiche',
  'language.dialogHelp':
    'Modifica i testi in inglese e italiano di questa voce. Le due lingue vengono memorizzate insieme; la voce originale resta invariata.',
};
