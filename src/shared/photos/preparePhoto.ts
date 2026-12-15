/*
 * Shrinks a chosen photo in the browser before upload: the longer edge to at most 1600 px,
 * encoded again as WebP. A browser that cannot write WebP gives JPEG for a JPEG source and PNG
 * otherwise. Storage accepts these three types only, up to 10 MiB a file (db/migrations).
 */

const MAX_PHOTO_EDGE_PX = 1600;

const PHOTO_QUALITY = 0.82;

// The file extension of each encoded type; anything else is PNG.
const photoExtensions: ReadonlyMap<string, string> = new Map([
  ['image/webp', 'webp'],
  ['image/jpeg', 'jpg'],
]);

export async function preparePhoto(file: File): Promise<File> {
  const image = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  try {
    const scale = Math.min(1, MAX_PHOTO_EDGE_PX / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Photo canvas is unavailable.');
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    // An unsupported encoder returns PNG. Keep transparency for PNG and WebP sources.
    let encoded = await encode(canvas, 'image/webp');
    if (encoded?.type !== 'image/webp' && file.type === 'image/jpeg') {
      encoded = (await encode(canvas, 'image/jpeg')) ?? encoded;
    }
    if (!encoded?.size) throw new Error('Could not encode the photo.');
    const extension = photoExtensions.get(encoded.type) ?? 'png';
    return new File([encoded], `photo.${extension}`, { type: encoded.type });
  } finally {
    image.close();
    canvas.width = canvas.height = 0;
  }
}

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, PHOTO_QUALITY));
}
