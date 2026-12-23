/* Messages of the Help screen around its topics, which are in features/guide. */

export const guideMessages = {
  'guide.back': 'Back to previous screen',
  'guide.start': 'Getting started',
  'guide.index': 'Topic index',
  'guide.search': 'Search the guide',
  'guide.clear': 'Clear search',
  'guide.oneMatch': '1 matching topic',
  'guide.matches': '{count} matching topics',
  'guide.noMatches': 'No matching topics. Try a different search or clear the search to see all topics.',
  'guide.title': 'How to use Myco',
  'guide.open': 'Help',
} as const;

export const italianGuideMessages: Record<keyof typeof guideMessages, string> = {
  'guide.back': 'Torna alla schermata precedente',
  'guide.start': 'Per iniziare',
  'guide.index': 'Indice degli argomenti',
  'guide.search': 'Cerca nella guida',
  'guide.clear': 'Cancella ricerca',
  'guide.oneMatch': '1 argomento trovato',
  'guide.matches': '{count} argomenti trovati',
  'guide.noMatches': 'Nessun argomento trovato. Prova un’altra ricerca o cancellala per vedere tutti gli argomenti.',
  'guide.title': 'Come usare Myco',
  'guide.open': 'Guida',
};
