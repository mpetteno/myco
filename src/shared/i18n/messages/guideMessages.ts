/* Messages of the Help screen around its topics, which are in features/guide. */

export const guideMessages = {
  'guide.back': 'Back',
  'guide.backToPlan': 'Back to plan',
  'guide.backToAccount': 'Back to account',
  'guide.start': 'Getting started',
  'guide.index': 'Topic index',
  'guide.search': 'Search the guide',
  'guide.clear': 'Clear search',
  'guide.matches': '{count} matching {count:topic|topics}',
  'guide.noMatches': 'No matching topics. Try a different search or clear the search to see all topics.',
  'guide.title': 'How to use Myco',
  'guide.open': 'Help',
} as const;

export const italianGuideMessages: Record<keyof typeof guideMessages, string> = {
  'guide.back': 'Indietro',
  'guide.backToPlan': 'Torna al piano',
  'guide.backToAccount': 'Torna all’account',
  'guide.start': 'Per iniziare',
  'guide.index': 'Indice degli argomenti',
  'guide.search': 'Cerca nella guida',
  'guide.clear': 'Cancella ricerca',
  'guide.matches': '{count} {count:argomento trovato|argomenti trovati}',
  'guide.noMatches': 'Nessun argomento trovato. Prova un’altra ricerca o cancellala per vedere tutti gli argomenti.',
  'guide.title': 'Come usare Myco',
  'guide.open': 'Guida',
};
