/* Messages of exporting a garden to a file and importing one. */

export const gardenTransferMessages = {
  'gardenTransfer.export': 'Export garden',
  'gardenTransfer.exporting': 'Exporting…',
  'gardenTransfer.exported': 'Downloaded {file}.',
  'gardenTransfer.photosLeftOut': '{count} {count:photo|photos} could not be found and {count:is|are} not in the file.',
  'gardenTransfer.exportTooLarge': 'This garden is too large to export.',
  'gardenTransfer.import': 'Import a garden',
  'gardenTransfer.reading': 'Reading the file…',
  'gardenTransfer.confirmTitle': 'Import this garden?',
  'gardenTransfer.confirmDescription': 'This makes a new garden that you own. Your other gardens do not change.',
  'gardenTransfer.missing':
    'Not in this catalogue: {names}. The garden still opens, without advice or care notes for them.',
  'gardenTransfer.fileGarden': 'Garden',
  'gardenTransfer.fileExported': 'Exported',
  'gardenTransfer.fileContents': 'Contents',
  'gardenTransfer.fileContentsValue':
    '{drafts} {drafts:draft|drafts}, {records} {records:record|records}, {activities} {activities:activity|activities}, {notes} {notes:note|notes}, {photos} {photos:photo|photos}',
  'gardenTransfer.confirm': 'Import garden',
  'gardenTransfer.importing': 'Importing…',
  'gardenTransfer.unreadable': 'This file could not be read. Choose it again.',
  'gardenTransfer.notGarden': 'This file is not a Myco garden.',
  'gardenTransfer.damaged': 'This file is damaged or was changed. Export the garden again.',
  'gardenTransfer.newer': 'This file comes from a newer version of Myco. Close Myco, open it again and try once more.',
  'gardenTransfer.notCovered': 'This garden’s region has no planting calendar here, so it cannot be imported.',
  'gardenTransfer.tooLarge': 'This file is too large to import.',
  'gardenTransfer.photosExpired': 'The photos took too long to send. Try again.',
} as const;

export const italianGardenTransferMessages: Record<keyof typeof gardenTransferMessages, string> = {
  'gardenTransfer.export': 'Esporta orto',
  'gardenTransfer.exporting': 'Esportazione…',
  'gardenTransfer.exported': 'Scaricato {file}.',
  'gardenTransfer.photosLeftOut':
    '{count} foto non {count:è stata trovata e non è|sono state trovate e non sono} nel file.',
  'gardenTransfer.exportTooLarge': 'Questo orto è troppo grande per essere esportato.',
  'gardenTransfer.import': 'Importa un orto',
  'gardenTransfer.reading': 'Lettura del file…',
  'gardenTransfer.confirmTitle': 'Importare questo orto?',
  'gardenTransfer.confirmDescription': 'Viene creato un nuovo orto di tua proprietà. Gli altri tuoi orti non cambiano.',
  'gardenTransfer.missing':
    'Assenti da questo catalogo: {names}. L’orto si apre comunque, ma senza consigli né note di cura per queste voci.',
  'gardenTransfer.fileGarden': 'Orto',
  'gardenTransfer.fileExported': 'Esportato',
  'gardenTransfer.fileContents': 'Contenuto',
  'gardenTransfer.fileContentsValue':
    '{drafts} {drafts:bozza|bozze}, {records} {records:registrazione|registrazioni}, {activities} {activities:attività|attività}, {notes} {notes:nota|note}, {photos} foto',
  'gardenTransfer.confirm': 'Importa orto',
  'gardenTransfer.importing': 'Importazione…',
  'gardenTransfer.unreadable': 'Non è stato possibile leggere questo file. Sceglilo di nuovo.',
  'gardenTransfer.notGarden': 'Questo file non è un orto di Myco.',
  'gardenTransfer.damaged': 'Questo file è danneggiato o è stato modificato. Esporta di nuovo l’orto.',
  'gardenTransfer.newer': 'Questo file proviene da una versione più recente di Myco. Chiudi Myco, riaprilo e riprova.',
  'gardenTransfer.notCovered':
    'La regione di questo orto non ha un calendario di semina qui, quindi l’orto non può essere importato.',
  'gardenTransfer.tooLarge': 'Questo file è troppo grande per essere importato.',
  'gardenTransfer.photosExpired': 'L’invio delle foto ha richiesto troppo tempo. Riprova.',
};
