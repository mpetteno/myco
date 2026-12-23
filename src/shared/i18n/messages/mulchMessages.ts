/*
 * Messages of mulch: layer depths and quantity estimates in the editors, and a material's estimate
 * settings in the catalogue.
 */

export const mulchMessages = {
  'mulch.layerOrder': 'Mulch layers, bottom to top',
  'mulch.estimateType': 'Estimate by',
  'mulch.bulk': 'Volume (litres)',
  'mulch.sheet': 'Coverage (m²)',
  'mulch.defaultDepth': 'Default layer depth',
  'mulch.layerDepth': 'Layer depth',
  'mulch.usingDefaultDepth': 'Default depth: {depth} cm',
  'mulch.useCatalogueSettings': 'Use current catalogue settings',
  'mulch.invalidDepth': 'Enter a positive layer depth in centimetres.',
  'mulch.bulkDensity': 'Bulk density',
  'mulch.sheetWeight': 'Sheet weight per square metre',
  'mulch.invalidWeight': 'Enter a positive value for the mulch weight.',
  'mulch.weightNeeded': 'Weight estimate needs a density or sheet weight.',
  'mulch.missingWeight': '{count} {count:layer has|layers have} no weight estimate',
  'mulch.invalidSettings': 'Check the mulch estimate settings.',
  'mulch.livingFromPlants': 'Living mulch is managed from the plant catalogue.',
  'mulch.estimate': 'Estimated amount: {quantity}',
  'mulch.depthNeeded': 'Layer depth needed',
  'mulch.partialEstimate': '{quantity} estimated so far',
  'mulch.missingDepth': '{count} {count:layer needs|layers need} a depth',
  'mulch.quantities': 'Mulch estimates',
  'mulch.basis': 'Estimates use the full area of each layer. Displayed amounts are rounded to whole units.',
  'mulch.duplicateMaterial': 'A mulch type with this name already exists. Edit the existing entry instead.',
  'mulch.invalidMaterial': 'Check the mulch name and notes.',
} as const;

export const italianMulchMessages: Record<keyof typeof mulchMessages, string> = {
  'mulch.layerOrder': 'Strati di pacciamatura, dal basso verso l’alto',
  'mulch.estimateType': 'Stima in base a',
  'mulch.bulk': 'Volume (litri)',
  'mulch.sheet': 'Superficie (m²)',
  'mulch.defaultDepth': 'Spessore predefinito dello strato',
  'mulch.layerDepth': 'Spessore dello strato',
  'mulch.usingDefaultDepth': 'Spessore predefinito: {depth} cm',
  'mulch.useCatalogueSettings': 'Usa le impostazioni del catalogo',
  'mulch.invalidDepth': 'Inserisci uno spessore positivo in centimetri.',
  'mulch.bulkDensity': 'Densità apparente',
  'mulch.sheetWeight': 'Peso del telo per metro quadrato',
  'mulch.invalidWeight': 'Inserisci un valore positivo per il peso della pacciamatura.',
  'mulch.weightNeeded': 'Per stimare il peso serve la densità o il peso del telo.',
  'mulch.missingWeight': 'Manca la stima del peso di {count} {count:strato|strati}',
  'mulch.invalidSettings': 'Controlla le impostazioni della stima della pacciamatura.',
  'mulch.livingFromPlants': 'La pacciamatura viva si gestisce dal catalogo delle piante.',
  'mulch.estimate': 'Quantità stimata: {quantity}',
  'mulch.depthNeeded': 'Serve lo spessore dello strato',
  'mulch.partialEstimate': 'Stima parziale di {quantity}',
  'mulch.missingDepth': 'Manca lo spessore di {count} {count:strato|strati}',
  'mulch.quantities': 'Stima della pacciamatura',
  'mulch.basis':
    'Le stime si basano sull’intera superficie di ogni strato. Le quantità visualizzate sono arrotondate all’unità.',
  'mulch.duplicateMaterial': 'Esiste già un tipo di pacciamatura con questo nome. Modifica la voce esistente.',
  'mulch.invalidMaterial': 'Controlla il nome e le note della pacciamatura.',
};
