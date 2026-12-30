/* Messages of the catalogue's export and import section. */

export const catalogueTransferMessages = {
  'catalogueTransfer.group': 'Data',
  'catalogueTransfer.section': 'Export and import',
  'catalogueTransfer.exportTitle': 'Export catalogue',
  'catalogueTransfer.exportHelp':
    'Download every catalogue entry, rule and translation as one file. Gardens, accounts and photos are not included.',
  'catalogueTransfer.export': 'Export catalogue',
  'catalogueTransfer.exporting': 'Exporting…',
  'catalogueTransfer.exported': 'Downloaded {file}.',
  'catalogueTransfer.importTitle': 'Import catalogue',
  'catalogueTransfer.importHelp':
    'Replace the whole catalogue with a catalogue export file. Entries keep the file’s IDs, and the catalogue’s photos are removed. After one import, import turns itself off.',
  'catalogueTransfer.choose': 'Choose export file',
  'catalogueTransfer.importOff':
    'Import is turned off in this environment. To import a file, turn it on as the deployment guide describes.',
  'catalogueTransfer.importUsed':
    'Import is now turned off. To import another file, turn it on again as the deployment guide describes.',
  'catalogueTransfer.importForCalendars':
    'Import the catalogue to add the planting calendars. Choose a catalogue export file.',
  'catalogueTransfer.askAdministrator': 'Ask a catalogue administrator to import the catalogue.',
  'catalogueTransfer.confirmTitle': 'Replace the whole catalogue?',
  'catalogueTransfer.confirmDescription':
    'Every catalogue entry in this environment is removed and replaced by the file’s contents. Gardens that use entries missing from the file will show them as unknown.',
  'catalogueTransfer.fileExported': 'Exported',
  'catalogueTransfer.fileSchema': 'Database version',
  'catalogueTransfer.fileRows': 'Contents',
  'catalogueTransfer.fileRowsValue': '{rows} {rows:row|rows} in {tables} {tables:table|tables}',
  'catalogueTransfer.unknownSchema': 'Not recorded',
  'catalogueTransfer.confirm': 'Replace catalogue',
  'catalogueTransfer.importing': 'Importing…',
  'catalogueTransfer.cancel': 'Cancel',
  'catalogueTransfer.imported': 'Imported {rows} {rows:row|rows}.',
  'catalogueTransfer.skippedColumns': 'Columns this database does not have were skipped: {columns}.',
  'catalogueTransfer.missingTables': 'The file has no data for: {tables}. Those tables are now empty.',
  'catalogueTransfer.invalidFile': 'This file is not a Myco catalogue export.',
  'catalogueTransfer.errorAccess': 'Only catalogue administrators can export or import the catalogue.',
  'catalogueTransfer.errorDisabled': 'Import is turned off in this environment.',
  'catalogueTransfer.errorData':
    'The file does not fit this database. Export again from a database at the same or an older version.',
  'catalogueTransfer.errorTimeout': 'The import took too long and was cancelled. Nothing was changed.',
} as const;

export const italianCatalogueTransferMessages: Record<keyof typeof catalogueTransferMessages, string> = {
  'catalogueTransfer.group': 'Dati',
  'catalogueTransfer.section': 'Esporta e importa',
  'catalogueTransfer.exportTitle': 'Esporta catalogo',
  'catalogueTransfer.exportHelp':
    'Scarica in un unico file tutte le voci del catalogo, le regole e le traduzioni. Orti, account e foto non sono inclusi.',
  'catalogueTransfer.export': 'Esporta catalogo',
  'catalogueTransfer.exporting': 'Esportazione…',
  'catalogueTransfer.exported': 'Scaricato {file}.',
  'catalogueTransfer.importTitle': 'Importa catalogo',
  'catalogueTransfer.importHelp':
    'Sostituisci l’intero catalogo con un file di esportazione del catalogo. Le voci mantengono gli ID del file e le foto del catalogo vengono rimosse. Dopo un’importazione, l’importazione si disattiva da sola.',
  'catalogueTransfer.choose': 'Scegli il file esportato',
  'catalogueTransfer.importOff':
    'L’importazione è disattivata in questo ambiente. Per importare un file, attivala come descritto nella guida al deployment.',
  'catalogueTransfer.importUsed':
    'L’importazione ora è disattivata. Per importare un altro file, riattivala come descritto nella guida al deployment.',
  'catalogueTransfer.importForCalendars':
    'Importa il catalogo per aggiungere i calendari di semina. Scegli un file di esportazione del catalogo.',
  'catalogueTransfer.askAdministrator': 'Chiedi a un amministratore del catalogo di importare il catalogo.',
  'catalogueTransfer.confirmTitle': 'Sostituire l’intero catalogo?',
  'catalogueTransfer.confirmDescription':
    'Tutte le voci del catalogo di questo ambiente vengono rimosse e sostituite dal contenuto del file. Gli orti che usano voci assenti dal file le mostreranno come sconosciute.',
  'catalogueTransfer.fileExported': 'Esportato',
  'catalogueTransfer.fileSchema': 'Versione del database',
  'catalogueTransfer.fileRows': 'Contenuto',
  'catalogueTransfer.fileRowsValue': '{rows} {rows:riga|righe} in {tables} {tables:tabella|tabelle}',
  'catalogueTransfer.unknownSchema': 'Non registrata',
  'catalogueTransfer.confirm': 'Sostituisci catalogo',
  'catalogueTransfer.importing': 'Importazione…',
  'catalogueTransfer.cancel': 'Annulla',
  'catalogueTransfer.imported': '{rows:Importata|Importate} {rows} {rows:riga|righe}.',
  'catalogueTransfer.skippedColumns': 'Le colonne assenti in questo database sono state ignorate: {columns}.',
  'catalogueTransfer.missingTables': 'Il file non contiene dati per: {tables}. Queste tabelle ora sono vuote.',
  'catalogueTransfer.invalidFile': 'Questo file non è un’esportazione del catalogo Myco.',
  'catalogueTransfer.errorAccess': 'Solo gli amministratori del catalogo possono esportarlo o importarlo.',
  'catalogueTransfer.errorDisabled': 'L’importazione è disattivata in questo ambiente.',
  'catalogueTransfer.errorData':
    'Il file non è compatibile con questo database. Esporta di nuovo da un database alla stessa versione o a una precedente.',
  'catalogueTransfer.errorTimeout':
    'L’importazione ha richiesto troppo tempo ed è stata annullata. Non è stato modificato nulla.',
};
