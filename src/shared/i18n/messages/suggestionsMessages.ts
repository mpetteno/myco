/* Messages of crop ideas: the panel and the reasons for or against a crop. */

export const suggestionsMessages = {
  'suggestions.title': 'Suggestions',
  'suggestions.date': 'Advice date',
  'suggestions.today': 'Today',
  'suggestions.loading': 'Loading suggestions…',
  'suggestions.referencesFailed': 'Reference guidance could not be loaded. Editing is still available.',
  'suggestions.historyFailed': 'History could not be loaded. Rotation advice is unavailable.',
  'suggestions.retry': 'Retry suggestions',
  'suggestions.more': 'Show more',
  'suggestions.use': 'Use this crop',
  'suggestions.useMixture': 'Use this mixture',
  'suggestions.component': 'Replace crop in',
  'suggestions.rowEntry': 'Row entry {number} · {crop}',
  'suggestions.sequenceEntry': 'Sequence entry {number} · {crop}',
  'suggestions.componentCandidates': 'Replacement crops',
  'suggestions.replaceComponent': 'Replace this crop',
  'suggestions.keepArrangement':
    'Replaces only the selected entry. Keeps row settings, section lengths, chosen spacing and mulch.',
  'suggestions.componentMissing': 'This row entry or section is no longer available. Choose a current entry.',
  'suggestions.patternIncomplete': 'Complete the pattern settings before applying a replacement.',
  'suggestions.patternInvalid':
    'This crop cannot use the current pattern settings. Check crop selections and minimum clearances in Areas.',
  'suggestions.patternChangesLayout':
    'This crop needs different plant positions or counts. Adjust the pattern in Areas first, or choose another crop.',
  'suggestions.alreadySelected': 'This saved crop reference is already selected.',
  'suggestions.staleComponent':
    'The pattern or selected entry changed. Review the refreshed suggestions before replacing a crop.',
  'suggestions.patternPlantSpacing': 'Retained plant gap: {actual} cm; saved recommendation: {recommended} cm.',
  'suggestions.patternRowSpacing': 'Retained row gap: {actual} cm; saved recommendation: {recommended} cm.',
  'suggestions.patternTransitionSpacing':
    'Retained gap between crops: {actual} cm; saved recommendation: {recommended} cm.',
  'suggestions.componentHistoryEvidence':
    '{crop} recorded on {date}, covering {percent}% of the selected entry’s ground.',
  'suggestions.add': 'Add area',
  'suggestions.chooseArea': 'Select or add an area to see planting choices for its ground.',
  'suggestions.empty': 'No planting references are available.',
  'suggestions.candidates': 'Planting and green manure',
  'suggestions.greenManure': 'Green manure',
  'suggestions.regionMissing': 'Set the garden region in Garden settings to enable seasonal advice.',
  'suggestions.calendarMissing': 'No growing calendar covers this garden region.',
  'suggestions.partialHistory':
    'Some of this ground has no recorded crop history. Rotation suitability is unknown there.',
  'suggestions.historyEvidence': '{crop} recorded on {date}, covering {percent}% of this area.',
  'suggestions.ongoing':
    'The last recorded state still contains {crop}. Check that the ground is available before replacing it.',
  'suggestions.inSeason': '{crop}: In the regional calendar window: {activity} · {method}. {notes}',
  'suggestions.outSeason': '{crop}: Outside the recorded sowing/planting windows for this month.',
  'suggestions.seasonUnknown': '{crop}: Sowing/planting timing is unknown in this regional calendar.',
  'suggestions.unavailable': '{crop}: The calendar explicitly has no applicable sowing/planting window.',
  'suggestions.rotationAvoid': 'Rotation caution after {crop}: {notes}',
  'suggestions.rotationFamily': 'Automatic rotation caution after {crop}: same family ({family}).',
  'suggestions.rotationGood': 'Favourable rotation after {crop}: {notes}',
  'suggestions.rotationInterval':
    'Allow {years} {years:year|years} between crops of this family. {crop} was last known present by {date}.',
  'suggestions.companionCaution': 'Companion caution with {crop}: {notes}',
  'suggestions.companionGood': 'Companion benefit with {crop}: {notes}',
  'suggestions.spacingUnknown': 'Spacing guidance is incomplete; check fit in the editor.',
  'suggestions.noFit':
    'The suggested row layout does not fit this area. Adjust its size or row settings before planting.',
  'suggestions.density': 'Set a sowing density after selecting this mixture.',
  'suggestions.cover':
    'This working plan has uncovered or unassigned ground. Consider mulch or green manure where appropriate.',
  'suggestions.mulch': 'Review mulch settings',
  'suggestions.depth': '{method} depth: {depth} cm. {notes}',
  'suggestions.harvest':
    'The regional harvest window includes this month; this does not establish that this crop is ready.',
} as const;

export const italianSuggestionsMessages: Record<keyof typeof suggestionsMessages, string> = {
  'suggestions.title': 'Suggerimenti',
  'suggestions.date': 'Data dei consigli',
  'suggestions.today': 'Oggi',
  'suggestions.loading': 'Caricamento dei suggerimenti…',
  'suggestions.referencesFailed': 'Impossibile caricare i consigli del catalogo. Puoi continuare a modificare.',
  'suggestions.historyFailed': 'Impossibile caricare la cronologia. Consigli sulla rotazione non disponibili.',
  'suggestions.retry': 'Riprova suggerimenti',
  'suggestions.more': 'Mostra altri',
  'suggestions.use': 'Usa questa coltura',
  'suggestions.useMixture': 'Usa questa miscela',
  'suggestions.component': 'Sostituisci la coltura in',
  'suggestions.rowEntry': 'Voce delle file {number} · {crop}',
  'suggestions.sequenceEntry': 'Voce della sequenza {number} · {crop}',
  'suggestions.componentCandidates': 'Colture sostitutive',
  'suggestions.replaceComponent': 'Sostituisci questa coltura',
  'suggestions.keepArrangement':
    'Sostituisce solo la voce selezionata. Mantiene file, lunghezze dei tratti, distanze scelte e pacciamatura.',
  'suggestions.componentMissing':
    'Questa voce delle file o questo tratto non è più disponibile. Scegli una voce attuale.',
  'suggestions.patternIncomplete': 'Completa le impostazioni dello schema prima di applicare una sostituzione.',
  'suggestions.patternInvalid':
    'Questa coltura non può usare le impostazioni attuali. Controlla colture e distanze minime in Aree.',
  'suggestions.patternChangesLayout':
    'Questa coltura richiede posizioni o quantità di piante diverse. Modifica prima lo schema in Aree oppure scegli un’altra coltura.',
  'suggestions.alreadySelected': 'Questo riferimento salvato della coltura è già selezionato.',
  'suggestions.staleComponent':
    'Lo schema o la voce selezionata sono cambiati. Controlla i suggerimenti aggiornati prima di sostituire una coltura.',
  'suggestions.patternPlantSpacing': 'Distanza mantenuta tra piante: {actual} cm; consiglio salvato: {recommended} cm.',
  'suggestions.patternRowSpacing': 'Distanza mantenuta tra file: {actual} cm; consiglio salvato: {recommended} cm.',
  'suggestions.patternTransitionSpacing':
    'Distanza mantenuta tra colture: {actual} cm; consiglio salvato: {recommended} cm.',
  'suggestions.componentHistoryEvidence':
    '{crop} registrata il {date}, sul {percent}% del terreno della voce selezionata.',
  'suggestions.add': 'Aggiungi area',
  'suggestions.chooseArea': 'Seleziona o aggiungi un’area per vedere le colture adatte al suo terreno.',
  'suggestions.empty': 'Nessun riferimento di coltivazione disponibile.',
  'suggestions.candidates': 'Colture e sovescio',
  'suggestions.greenManure': 'Sovescio',
  'suggestions.regionMissing': 'Imposta la regione in Modifica giardino per attivare i consigli stagionali.',
  'suggestions.calendarMissing': 'Nessun calendario di coltivazione copre la regione del giardino.',
  'suggestions.partialHistory':
    'Parte di questo terreno non ha colture registrate. L’idoneità della rotazione è sconosciuta.',
  'suggestions.historyEvidence': '{crop} registrata il {date}, sul {percent}% di questa area.',
  'suggestions.ongoing':
    'L’ultimo stato registrato contiene ancora {crop}. Verifica che il terreno sia disponibile prima di sostituirla.',
  'suggestions.inSeason': '{crop}: Nel periodo del calendario regionale: {activity} · {method}. {notes}',
  'suggestions.outSeason': '{crop}: Fuori dai periodi di semina e impianto registrati per questo mese.',
  'suggestions.seasonUnknown': '{crop}: Periodo di semina o impianto sconosciuto nel calendario regionale.',
  'suggestions.unavailable': '{crop}: Il calendario non prevede periodi applicabili di semina o impianto.',
  'suggestions.rotationAvoid': 'Attenzione alla rotazione dopo {crop}: {notes}',
  'suggestions.rotationFamily': 'Attenzione automatica alla rotazione dopo {crop}: stessa famiglia ({family}).',
  'suggestions.rotationGood': 'Rotazione favorevole dopo {crop}: {notes}',
  'suggestions.rotationInterval':
    'Attendi {years} {years:anno|anni} tra colture della stessa famiglia. {crop} risultava presente fino al {date}.',
  'suggestions.companionCaution': 'Attenzione alla consociazione con {crop}: {notes}',
  'suggestions.companionGood': 'Consociazione favorevole con {crop}: {notes}',
  'suggestions.spacingUnknown': 'Distanze consigliate incomplete; verifica lo spazio nell’editor.',
  'suggestions.noFit': 'La disposizione delle file non entra nell’area. Modifica dimensioni o file prima di piantare.',
  'suggestions.density': 'Imposta la densità di semina dopo aver selezionato la miscela.',
  'suggestions.cover':
    'Il piano contiene terreno scoperto o non assegnato. Valuta pacciamatura o sovescio dove opportuno.',
  'suggestions.mulch': 'Controlla la pacciamatura',
  'suggestions.depth': 'Profondità per {method}: {depth} cm. {notes}',
  'suggestions.harvest':
    'Il calendario regionale include questo mese per la raccolta; non garantisce che la coltura sia pronta.',
};
