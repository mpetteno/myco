/*
 * Messages of the Account panel: who is signed in, the language of the interface and sign out.
 */

export const accountMessages = {
  'account.language': 'Interface language',
  'account.browserLanguage': 'Use browser language',
  'account.languageHelp':
    'Saved to your account and used on your other devices. Catalogue text follows this language when a translation is available.',
  'account.languageFailed': 'Could not save your language. Your previous preference is still selected. Try again.',
  'account.changePassword': 'Change password',
  'account.currentPassword': 'Current password',
  'account.currentPasswordWrong': 'The current password is not correct.',
  'account.passwordChanged': 'Password changed. Your other devices will have to sign in again.',
  'account.signedIn': 'Signed in as',
  'account.signOutHelp': 'Your gardens stay saved when you sign out. Pending changes are saved before signing out.',
  'account.signOut': 'Sign out',
  'account.title': 'Account',
} as const;

export const italianAccountMessages: Record<keyof typeof accountMessages, string> = {
  'account.language': 'Lingua dell’interfaccia',
  'account.browserLanguage': 'Usa la lingua del browser',
  'account.languageHelp':
    'Memorizzata nel tuo account e usata sugli altri dispositivi. Il catalogo segue questa lingua quando è disponibile una traduzione.',
  'account.languageFailed':
    'Impossibile memorizzare la lingua. La preferenza precedente è ancora selezionata. Riprova.',
  'account.changePassword': 'Cambia password',
  'account.currentPassword': 'Password attuale',
  'account.currentPasswordWrong': 'La password attuale non è corretta.',
  'account.passwordChanged': 'Password cambiata. Sugli altri dispositivi dovrai accedere di nuovo.',
  'account.signedIn': 'Accesso effettuato come',
  'account.signOutHelp':
    'Gli orti restano memorizzati quando esci. Le modifiche in attesa vengono memorizzate prima dell’uscita.',
  'account.signOut': 'Esci',
  'account.title': 'Account',
};
