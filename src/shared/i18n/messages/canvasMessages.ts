/* Messages of the canvas controls: zoom, fit, focus and pan. */

export const canvasMessages = {
  'canvas.zoomOut': 'Zoom out',
  'canvas.zoomIn': 'Zoom in',
  'canvas.gardenView': 'Garden view',
  'canvas.bedView': 'Bed view',
  'canvas.fitGarden': 'Fit garden',
  'canvas.fitBed': 'Fit bed',
  'canvas.focusBed': 'Focus bed',
  'canvas.focusArea': 'Focus area',
  'canvas.panView': 'Pan view',
} as const;

export const italianCanvasMessages: Record<keyof typeof canvasMessages, string> = {
  'canvas.zoomOut': 'Riduci zoom',
  'canvas.zoomIn': 'Aumenta zoom',
  'canvas.gardenView': 'Vista dell’orto',
  'canvas.bedView': 'Vista della proda',
  'canvas.fitGarden': 'Inquadra orto',
  'canvas.fitBed': 'Inquadra proda',
  'canvas.focusBed': 'Inquadra selezione',
  'canvas.focusArea': 'Inquadra area',
  'canvas.panView': 'Sposta vista',
};
