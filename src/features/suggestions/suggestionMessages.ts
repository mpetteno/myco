export const suggestionMessages = {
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
  'suggestions.rowEntry': 'Row entry {number} · {plant}',
  'suggestions.sequenceEntry': 'Sequence entry {number} · {plant}',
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
    '{plant} recorded on {date}, covering {percent}% of the selected entry’s ground.',
  'suggestions.add': 'Add area',
  'suggestions.chooseArea': 'Select or add an area to see planting choices for its ground.',
  'suggestions.empty': 'No planting references are available.',
  'suggestions.current': 'Your current selection',
  'suggestions.candidates': 'Planting and green manure',
  'suggestions.greenManure': 'Green manure',
  'suggestions.care': 'Care reference for {plant}',
  'suggestions.regionMissing': 'Set the garden region in Garden settings to enable seasonal advice.',
  'suggestions.calendarMissing': 'No growing calendar covers this garden region.',
  'suggestions.partialHistory':
    'Some of this ground has no recorded crop history. Rotation suitability is unknown there.',
  'suggestions.historyEvidence': '{plant} recorded on {date}, covering {percent}% of this area.',
  'suggestions.ongoing':
    'The last recorded state still contains {plant}. Check that the ground is available before replacing it.',
  'suggestions.inSeason': '{plant}: In the regional calendar window: {activity} · {method}. {notes}',
  'suggestions.outSeason': '{plant}: Outside the recorded sowing/planting windows for this month.',
  'suggestions.seasonUnknown': '{plant}: Sowing/planting timing is unknown in this regional calendar.',
  'suggestions.unavailable': '{plant}: The calendar explicitly has no applicable sowing/planting window.',
  'suggestions.rotationAvoid': 'Rotation caution after {plant}: {notes}',
  'suggestions.rotationFamily': 'Automatic rotation caution after {plant}: same family ({family}).',
  'suggestions.rotationGood': 'Favourable rotation after {plant}: {notes}',
  'suggestions.rotationInterval':
    'Allow {years} years between crops of this family. {plant} was last known present by {date}.',
  'suggestions.companionCaution': 'Companion caution with {plant}: {notes}',
  'suggestions.companionGood': 'Companion benefit with {plant}: {notes}',
  'suggestions.spacingUnknown': 'Spacing guidance is incomplete; check fit in the editor.',
  'suggestions.noFit':
    'The suggested row layout does not fit this area. Adjust its size or row settings before planting.',
  'suggestions.density': 'Set a sowing density after selecting this mixture.',
  'suggestions.cover':
    'This working plan has uncovered or unassigned ground. Consider mulch or green manure where appropriate.',
  'suggestions.mulch': 'Review mulch settings',
  'suggestions.recordedOnly':
    'History dates are observations, not inferred sowing or harvest dates. Missing history does not establish safe rotation.',
  'suggestions.depth': '{method} depth: {depth} cm. {notes}',
  'suggestions.harvest':
    'The regional harvest window includes this month; this does not establish that this crop is ready.',
};

export const italianSuggestionMessages: Record<keyof typeof suggestionMessages, string> = {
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
  'suggestions.rowEntry': 'Voce delle file {number} · {plant}',
  'suggestions.sequenceEntry': 'Voce della sequenza {number} · {plant}',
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
    '{plant} registrata il {date}, sul {percent}% del terreno della voce selezionata.',
  'suggestions.add': 'Aggiungi area',
  'suggestions.chooseArea': 'Seleziona o aggiungi un’area per vedere le colture adatte al suo terreno.',
  'suggestions.empty': 'Nessun riferimento di coltivazione disponibile.',
  'suggestions.current': 'La selezione attuale',
  'suggestions.candidates': 'Colture e sovescio',
  'suggestions.greenManure': 'Sovescio',
  'suggestions.care': 'Indicazioni di cura per {plant}',
  'suggestions.regionMissing': 'Imposta la regione in Modifica giardino per attivare i consigli stagionali.',
  'suggestions.calendarMissing': 'Nessun calendario di coltivazione copre la regione del giardino.',
  'suggestions.partialHistory':
    'Parte di questo terreno non ha colture registrate. L’idoneità della rotazione è sconosciuta.',
  'suggestions.historyEvidence': '{plant} registrata il {date}, sul {percent}% di questa area.',
  'suggestions.ongoing':
    'L’ultimo stato registrato contiene ancora {plant}. Verifica che il terreno sia disponibile prima di sostituirla.',
  'suggestions.inSeason': '{plant}: Nel periodo del calendario regionale: {activity} · {method}. {notes}',
  'suggestions.outSeason': '{plant}: Fuori dai periodi di semina e impianto registrati per questo mese.',
  'suggestions.seasonUnknown': '{plant}: Periodo di semina o impianto sconosciuto nel calendario regionale.',
  'suggestions.unavailable': '{plant}: Il calendario non prevede periodi applicabili di semina o impianto.',
  'suggestions.rotationAvoid': 'Attenzione alla rotazione dopo {plant}: {notes}',
  'suggestions.rotationFamily': 'Attenzione automatica alla rotazione dopo {plant}: stessa famiglia ({family}).',
  'suggestions.rotationGood': 'Rotazione favorevole dopo {plant}: {notes}',
  'suggestions.rotationInterval':
    'Attendi {years} anni tra colture della stessa famiglia. {plant} risultava presente fino al {date}.',
  'suggestions.companionCaution': 'Attenzione alla consociazione con {plant}: {notes}',
  'suggestions.companionGood': 'Consociazione favorevole con {plant}: {notes}',
  'suggestions.spacingUnknown': 'Distanze consigliate incomplete; verifica lo spazio nell’editor.',
  'suggestions.noFit': 'La disposizione delle file non entra nell’area. Modifica dimensioni o file prima di piantare.',
  'suggestions.density': 'Imposta la densità di semina dopo aver selezionato la miscela.',
  'suggestions.cover':
    'Il piano contiene terreno scoperto o non assegnato. Valuta pacciamatura o sovescio dove opportuno.',
  'suggestions.mulch': 'Controlla la pacciamatura',
  'suggestions.recordedOnly':
    'Le date della cronologia sono osservazioni, non date dedotte di semina o raccolta. La mancanza di registrazioni non garantisce una rotazione sicura.',
  'suggestions.depth': 'Profondità per {method}: {depth} cm. {notes}',
  'suggestions.harvest':
    'Il calendario regionale include questo mese per la raccolta; non garantisce che la coltura sia pronta.',
};

// Reference labels used by the advice panel; other existing UI keeps its
// ordinary English fallback until its language catalogue is extended.
export const italianAdviceReferenceMessages = {
  'catalogue.label.sunlight': 'Esposizione',
  'catalogue.label.tolerates_shade': 'Tollera l’ombra',
  'catalogue.label.rotation_interval_years': 'Intervallo di rotazione (anni)',
  'catalogue.label.organic_feed_level': 'Apporto di concime organico',
  'catalogue.label.feed_in_planting_hole': 'Concimazione nella buca di impianto',
  'catalogue.label.monthly_feeding': 'Concimazione mensile',
  'catalogue.label.reduce_water_before_harvest': 'Ridurre l’acqua prima della raccolta',
  'catalogue.label.stop_water_before_harvest': 'Sospendere l’acqua prima della raccolta',
  'catalogue.label.watering_notes': 'Indicazioni di irrigazione',
  'catalogue.label.yes': 'Sì',
  'catalogue.label.no': 'No',
  'catalogue.option.full_sun': 'Pieno sole',
  'catalogue.option.sun_or_part_shade': 'Sole o mezz’ombra',
  'catalogue.option.low': 'Basso',
  'catalogue.option.medium': 'Medio',
  'catalogue.option.abundant': 'Abbondante',
  'catalogue.option.direct_sowing': 'Semina diretta',
  'catalogue.option.seedbed_sowing': 'Semina in semenzaio',
  'catalogue.option.transplant': 'Trapianto',
  'catalogue.option.harvest': 'Raccolta',
  'catalogue.option.seed': 'Seme',
  'catalogue.option.crown': 'Corona',
  'catalogue.option.bulb': 'Bulbo',
  'catalogue.option.tuber': 'Tubero',
  'catalogue.option.sucker': 'Pollone',
  'catalogue.option.offset': 'Propaggine',
  'catalogue.option.plant': 'Piantina',
};
