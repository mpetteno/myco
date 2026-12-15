/*
 * preparePhoto, run in Node with a stand-in canvas: the browser decodes and shrinks the photo,
 * and the shrunk file, not the original, is held to the 10 MiB that storage accepts.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { preparePhoto } = await loadModule('src/shared/photos/preparePhoto.ts', 'prepare-photo');

const MIB = 1024 * 1024;

// The globals the stand-in browser replaces, given back afterwards.
const { createImageBitmap, document } = globalThis;

after(() => {
  Object.assign(globalThis, { createImageBitmap, document });
  cleanupModules();
});

// A browser that decodes a 4000 × 3000 photo and encodes the shrunk one at `bytes`.
function browser(bytes) {
  const canvas = { width: 0, height: 0 };
  canvas.getContext = () => ({ drawImage() {} });
  canvas.toBlob = (done, type) => done(new Blob([new Uint8Array(bytes)], { type }));
  globalThis.createImageBitmap = async () => ({ width: 4000, height: 3000, close() {} });
  globalThis.document = { createElement: () => canvas };
  return canvas;
}

test(
  'a large original that shrinks under 10 MiB is kept, and a shrunk photo over 10 MiB is refused',
  { todo: 'red: photos are checked before they are shrunk (Stage 2)' },
  async () => {
    browser(2 * MIB);
    const original = new File([new Uint8Array(12 * MIB)], 'large.jpg', { type: 'image/jpeg' });
    const prepared = await preparePhoto(original);
    assert.equal(prepared.type, 'image/webp');
    assert.equal(prepared.size, 2 * MIB);
    browser(10 * MIB + 1);
    await assert.rejects(preparePhoto(original));
  },
);
