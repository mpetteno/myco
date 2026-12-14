/*
 * Messages about mulch: layer depths and quantity estimates in the editors, and a material's
 * estimate settings in the catalogue. Each key has English and Italian.
 */

export const mulchMessages = {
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
  'mulch.missingWeightOne': '1 layer has no weight estimate',
  'mulch.missingWeightMany': '{count} layers have no weight estimate',
  'mulch.invalidSettings': 'Check the mulch estimate settings.',
  'mulch.livingFromPlants': 'Living mulch is managed from the plant catalogue.',
  'mulch.errorStaleOrAccess':
    'This entry changed or your administrator access was removed. Return to the catalogue and refresh before editing again.',
  'mulch.estimate': 'Estimated amount: {quantity}',
  'mulch.depthNeeded': 'Layer depth needed',
  'mulch.partialEstimate': '{quantity} estimated so far',
  'mulch.missingDepthOne': '1 layer needs a depth',
  'mulch.missingDepthMany': '{count} layers need a depth',
  'mulch.quantities': 'Mulch estimates',
  'mulch.basis': 'Estimates use the full area of each layer. Displayed amounts are rounded to whole units.',
} as const;

export const italianMulchMessages = {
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
  'mulch.missingWeightOne': 'Manca la stima del peso di 1 strato',
  'mulch.missingWeightMany': 'Manca la stima del peso di {count} strati',
  'mulch.invalidSettings': 'Controlla le impostazioni della stima della pacciamatura.',
  'mulch.livingFromPlants': 'La pacciamatura viva si gestisce dal catalogo delle piante.',
  'mulch.errorStaleOrAccess':
    'Questa voce è cambiata o il tuo accesso da amministratore è stato rimosso. Torna al catalogo e aggiorna prima di modificarla di nuovo.',
  'mulch.estimate': 'Quantità stimata: {quantity}',
  'mulch.depthNeeded': 'Serve lo spessore dello strato',
  'mulch.partialEstimate': 'Stima parziale di {quantity}',
  'mulch.missingDepthOne': 'Manca lo spessore di 1 strato',
  'mulch.missingDepthMany': 'Manca lo spessore di {count} strati',
  'mulch.quantities': 'Stima della pacciamatura',
  'mulch.basis':
    'Le stime si basano sull’intera superficie di ogni strato. Le quantità visualizzate sono arrotondate all’unità.',
} satisfies Record<keyof typeof mulchMessages, string>;
