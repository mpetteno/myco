/* Messages of a garden's location and its region. */

export const locationMessages = {
  'location.title': 'Garden location',
  'location.region': 'Region',
  'location.chooseRegion': 'Choose a region',
  'location.city': 'City (optional)',
  'location.required': 'Choose a supported garden region.',
  'location.save': 'Save location',
  'location.calendarFailed': 'Could not load calendar guidance. Try again.',
  'location.noCoverage': 'No region has a planting calendar yet, so no garden can be created.',
  'location.notCovered': 'This region has no planting calendar yet. Choose another region.',
} as const;

export const italianLocationMessages: Record<keyof typeof locationMessages, string> = {
  'location.title': 'Posizione dell’orto',
  'location.region': 'Regione',
  'location.chooseRegion': 'Scegli una regione',
  'location.city': 'Città (facoltativa)',
  'location.required': 'Scegli una regione supportata per l’orto.',
  'location.save': 'Salva posizione',
  'location.calendarFailed': 'Impossibile caricare le indicazioni del calendario. Riprova.',
  'location.noCoverage': 'Nessuna regione ha ancora un calendario di semina, quindi non si può creare un orto.',
  'location.notCovered': 'Questa regione non ha ancora un calendario di semina. Scegli un’altra regione.',
};
