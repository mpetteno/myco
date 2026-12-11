const maxPhotoEdge = 1600;
const photoQuality = 0.82;

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise(resolve => canvas.toBlob(resolve, type, photoQuality));
}

export async function prepareNotePhoto(file: File): Promise<File> {
  const image = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  try {
    const scale = Math.min(1, maxPhotoEdge / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Photo canvas is unavailable.');
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    // An unsupported encoder returns PNG. Keep transparency for PNG and WebP sources.
    let encoded = await encode(canvas, 'image/webp');
    if (encoded?.type !== 'image/webp' && file.type === 'image/jpeg') {
      encoded = await encode(canvas, 'image/jpeg') ?? encoded;
    }
    if (!encoded?.size) throw new Error('Could not encode the photo.');
    const extension = encoded.type === 'image/webp' ? 'webp' : encoded.type === 'image/jpeg' ? 'jpg' : 'png';
    return new File([encoded], `note-photo.${extension}`, { type: encoded.type });
  } finally {
    image.close();
    canvas.width = canvas.height = 0;
  }
}
