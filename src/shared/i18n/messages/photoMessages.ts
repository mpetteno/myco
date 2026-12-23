/* Messages of the photo field and its camera, in notes and in the catalogue. */

export const photoMessages = {
  'photo.label': 'Photo (optional)',
  'photo.description': 'Photo attached to note',
  'photo.help': 'A photo up to 50 MB. It is made smaller before it is saved.',
  'photo.remove': 'Remove photo',
  'photo.clearError': 'Clear file error',
  'photo.preparationFailed': 'Could not prepare this photo. Try a different image.',
  'photo.loadFailed': 'Could not load the photo.',
  'photo.uploadFailed': 'Could not upload the photo. Try again.',
  'photo.expired': 'Select the photo again to retry the upload.',
  'photo.take': 'Take photo',
  'photo.choose': 'Choose photo',
  'photo.capture': 'Capture photo',
  'photo.closeCamera': 'Close camera',
  'photo.cameraOpening': 'Opening camera…',
  'photo.cameraFailed': 'Could not use the camera. Check camera permissions or choose a photo.',
} as const;

export const italianPhotoMessages: Record<keyof typeof photoMessages, string> = {
  'photo.label': 'Foto (facoltativa)',
  'photo.description': 'Foto allegata alla nota',
  'photo.help': 'Una foto fino a 50 MB. Viene ridotta prima del salvataggio.',
  'photo.remove': 'Rimuovi foto',
  'photo.clearError': 'Cancella l’errore del file',
  'photo.preparationFailed': 'Impossibile preparare la foto. Prova con un’altra immagine.',
  'photo.loadFailed': 'Impossibile caricare la foto.',
  'photo.uploadFailed': 'Impossibile caricare la foto. Riprova.',
  'photo.expired': 'Seleziona di nuovo la foto per riprovare.',
  'photo.take': 'Scatta foto',
  'photo.choose': 'Scegli foto',
  'photo.capture': 'Scatta',
  'photo.closeCamera': 'Chiudi fotocamera',
  'photo.cameraOpening': 'Apertura della fotocamera…',
  'photo.cameraFailed': 'Impossibile usare la fotocamera. Controlla le autorizzazioni o scegli una foto.',
};
