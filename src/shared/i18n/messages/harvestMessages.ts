/* Messages of the harvest season in the calendars. */

export const harvestMessages = {
  'harvest.title': 'In harvest season',
  'harvest.month': 'Harvest guidance for {month}',
  'harvest.countOne': '1 entry in harvest season',
  'harvest.countMany': '{count} entries in harvest season',
  'harvest.checkPlants': 'Check the plants for ripeness.',
  'harvest.future': 'Based on the {date} record, assuming these plants are still present.',
  'harvest.livingMulch': 'Living mulch',
  'harvest.noCoverage': 'Regional harvest guidance is unavailable for {gardens}.',
  'harvest.loadFailed': 'Some harvest guidance could not be loaded. Refresh the calendar to try again.',
} as const;

export const italianHarvestMessages: Record<keyof typeof harvestMessages, string> = {
  'harvest.title': 'In stagione di raccolta',
  'harvest.month': 'Indicazioni per la raccolta a {month}',
  'harvest.countOne': '1 voce in stagione di raccolta',
  'harvest.countMany': '{count} voci in stagione di raccolta',
  'harvest.checkPlants': 'Controlla se le piante sono pronte per la raccolta.',
  'harvest.future': 'Basato sulla registrazione del {date}, se queste piante sono ancora presenti.',
  'harvest.livingMulch': 'Pacciamatura viva',
  'harvest.noCoverage': 'Le indicazioni regionali sulla raccolta non sono disponibili per {gardens}.',
  'harvest.loadFailed':
    'Alcune indicazioni sulla raccolta non sono state caricate. Aggiorna il calendario per riprovare.',
};
