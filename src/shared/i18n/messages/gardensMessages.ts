/*
 * Messages of the list of gardens, a new garden, and what is wrong with a garden's document.
 */

export const gardensMessages = {
  'gardens.back': 'Back to gardens',
  'gardens.title': 'Gardens',
  'gardens.yours': 'Your gardens',
  'gardens.loading': 'Loading your gardens',
  'gardens.first': 'Create your first garden to start planning, or refresh to check for gardens shared with you.',
  'gardens.createFirst': 'Create a garden',
  'gardens.chooseHint': 'Choose one of your gardens, or create another.',
  'gardens.choose': 'Choose a garden',
  'gardens.pageMissing': 'This page does not exist.',
  'gardens.openNow': 'Open now',
  'gardens.reload': 'Reload this garden',
  'gardens.refresh': 'Refresh gardens',
  'gardens.refreshing': 'Refreshing gardens…',
  'gardens.create': 'Create garden',
  'gardens.createAnother': 'Create another garden',
  'gardens.creating': 'Creating…',
  'gardens.own': 'Your garden',
  'gardens.shared': 'Shared · Can edit',
  'gardens.dimensionInvalid': 'Enter at least 5 cm.',
  'gardens.dimensionTooLarge': 'The size is too large.',
  'gardens.mayExist':
    'The earlier try may already have made a garden with the details sent then. Press Create garden again: it opens that garden if it was made, or makes one with these details.',
  'gardens.newDimensions': 'Dimensions snap to the nearest 5 cm. The garden starts without beds.',
  'gardens.invalidSeedbed': 'Check the seedbed sowing quantities and crops.',
  'gardens.invalidDimensions': 'Garden dimensions must be positive multiples of 5 cm.',
  'gardens.invalidBed': 'A bed has invalid dimensions or a position outside the garden.',
  'gardens.overlappingBeds': 'Beds cannot overlap.',
} as const;

export const italianGardensMessages: Record<keyof typeof gardensMessages, string> = {
  'gardens.back': 'Torna agli orti',
  'gardens.title': 'Orti',
  'gardens.yours': 'I tuoi orti',
  'gardens.loading': 'Caricamento dei tuoi orti',
  'gardens.first':
    'Crea il tuo primo orto per iniziare a pianificare oppure aggiorna l’elenco per vedere gli orti condivisi con te.',
  'gardens.createFirst': 'Crea un orto',
  'gardens.chooseHint': 'Scegli uno dei tuoi orti oppure creane un altro.',
  'gardens.choose': 'Scegli un orto',
  'gardens.pageMissing': 'Questa pagina non esiste.',
  'gardens.openNow': 'Aperto ora',
  'gardens.reload': 'Ricarica questo orto',
  'gardens.refresh': 'Aggiorna gli orti',
  'gardens.refreshing': 'Aggiornamento degli orti…',
  'gardens.create': 'Crea orto',
  'gardens.createAnother': 'Crea un altro orto',
  'gardens.creating': 'Creazione…',
  'gardens.own': 'Il tuo orto',
  'gardens.shared': 'Condiviso · Puoi modificarlo',
  'gardens.dimensionInvalid': 'Inserisci almeno 5 cm.',
  'gardens.dimensionTooLarge': 'La misura è troppo grande.',
  'gardens.mayExist':
    'Il tentativo precedente potrebbe aver già creato un orto con i dati inviati allora. Premi di nuovo Crea orto: apre quell’orto se è stato creato, altrimenti ne crea uno con questi dati.',
  'gardens.newDimensions':
    'Le dimensioni vengono arrotondate al multiplo di 5 cm più vicino. All’inizio l’orto è privo di prode.',
  'gardens.invalidSeedbed': 'Controlla le quantità di semina e le colture nel semenzaio.',
  'gardens.invalidDimensions': 'Le dimensioni dell’orto devono essere multipli positivi di 5 cm.',
  'gardens.invalidBed': 'Una proda ha dimensioni non valide oppure si trova fuori dall’orto.',
  'gardens.overlappingBeds': 'Le prode non possono sovrapporsi.',
};
