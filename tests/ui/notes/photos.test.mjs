/*
 * The photo of a form, seen in a note: why a file is refused, the two ways on, and where the
 * focus goes when the camera opens and closes.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { act, button, change, click, currentForm, f, open, submit } from '../../support/ui/workspace.mjs';

const MIB = 1024 * 1024;

const library = () => currentForm().querySelector('input[type="file"]:not([capture])');

const choose = (file) =>
  act(async () => {
    Object.defineProperty(library(), 'files', { configurable: true, value: [file] });
    library().dispatchEvent(new Event('change', { bubbles: true }));
  });

const picture = (name = 'tomato', bytes) => {
  const file = new File([name], `${name}.png`, { type: 'image/png' });
  if (bytes) Object.defineProperty(file, 'size', { value: bytes });
  return file;
};

const alerts = () =>
  [...currentForm().querySelectorAll('[role="alert"]')]
    .map((line) => line.textContent)
    .filter(Boolean)
    .join(' ');

async function newNote(options) {
  await open(options);
  await click('Notes');
  await click('Add note');
  await change(currentForm().querySelector('textarea'), 'First tomato');
}

// The browser could not draw the photo shown.
const undrawable = () => act(async () => currentForm().querySelector('img').dispatchEvent(new window.Event('error')));

// A new note with a file chosen that is not a photo.
async function notAPhoto() {
  await newNote();
  await choose(new File(['pdf'], 'plan.pdf', { type: 'application/pdf' }));
}

test('a file that is not a photo says so and holds the note until a choice is made', async () => {
  await notAPhoto();
  assert.equal(alerts(), 'This file is not a photo. Choose an image.');
  assert.match(currentForm().textContent, /A photo up to 50 MB\./);
  assert.equal(button('Save note').disabled, true);
});

test('Choose another photo, after a file that is not a photo, opens the picker', async () => {
  await notAPhoto();
  let opened = 0;
  library().addEventListener('click', () => {
    opened += 1;
  });
  await click('Choose another photo');
  assert.equal(opened, 1);
});

test('Continue without a photo, after a file that is not a photo, lets the note be saved', async () => {
  await notAPhoto();
  await click('Continue without a photo');
  assert.equal(alerts(), '');
  assert.equal(button('Save note').disabled, false);
  assert.ok(button('Choose photo'));
});

test('a photo over 50 MB says how large it may be', async () => {
  await newNote();
  await choose(picture('huge', 60 * MIB));
  assert.equal(alerts(), 'This photo is larger than 50 MB. Choose a smaller one.');
});

test('a photo the browser cannot open says so, and is not kept', async () => {
  await newNote();
  await choose(picture('broken'));
  await undrawable();
  assert.equal(alerts(), 'This photo cannot be opened here. Try a JPEG or PNG.');
  assert.equal(button('Save note').disabled, true);
  await click('Continue without a photo');
  await submit();
  assert.equal(f().noteWrites[0].note.photoPath ?? null, null);
});

test('a photo whose kind the browser does not know is tried before it is refused', async () => {
  await newNote();
  await choose(new File(['heic'], 'tomato.heic'));
  assert.equal(alerts(), '');
  await undrawable();
  assert.equal(alerts(), 'This photo cannot be opened here. Try a JPEG or PNG.');
});

test('a refused file leaves the photo chosen before it', async () => {
  await newNote();
  await choose(picture('good'));
  await choose(picture('broken'));
  await undrawable();
  await click('Keep the current photo');
  assert.equal(alerts(), '');
  await submit();
  assert.match(f().noteWrites[0].note.photoPath, /^garden-a\//);
});

test('the focus goes to Capture photo, and back to Take photo', async () => {
  const devices = navigator.mediaDevices;
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: async () => ({ getTracks: () => [] }) },
  });
  window.HTMLMediaElement.prototype.play = async () => {};
  try {
    await newNote();
    button('Take photo').focus();
    await click('Take photo');
    await act(async () =>
      currentForm()
        .querySelector('video')
        .dispatchEvent(new window.Event('playing', { bubbles: true })),
    );
    assert.equal(document.activeElement, button('Capture photo'));
    await click('Close camera');
    assert.equal(document.activeElement, button('Take photo'));
  } finally {
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: devices });
  }
});

// Runs `work` on a device whose camera answers `ask`; what `track.stop` was called on is counted.
async function withCamera(ask, work) {
  const devices = navigator.mediaDevices;
  const { getContext, toBlob } = window.HTMLCanvasElement.prototype;
  const camera = { stopped: 0, asked: undefined };
  const media = { getTracks: () => [{ stop: () => (camera.stopped += 1) }] };
  const getUserMedia = async (options) => {
    camera.asked = options;
    return ask(media);
  };
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  window.HTMLMediaElement.prototype.play = async () => {};
  window.HTMLCanvasElement.prototype.getContext = () => ({ drawImage() {} });
  window.HTMLCanvasElement.prototype.toBlob = (done, type) => done(new Blob(['frame'], { type }));
  try {
    await work(camera);
  } finally {
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: devices });
    Object.assign(window.HTMLCanvasElement.prototype, { getContext, toBlob });
  }
}

test('a photo taken with the camera is the photo of the note, and the camera is let go', () =>
  withCamera(
    (media) => media,
    async (camera) => {
      await newNote();
      await click('Take photo');
      assert.deepEqual(camera.asked, { audio: false, video: { facingMode: { ideal: 'environment' } } });
      assert.equal(button('Capture photo').disabled, true, 'nothing to take before the camera shows');
      const video = currentForm().querySelector('video');
      Object.defineProperties(video, { videoWidth: { value: 640 }, videoHeight: { value: 480 } });
      await act(async () => video.dispatchEvent(new window.Event('playing', { bubbles: true })));
      await click('Capture photo');
      assert.equal(currentForm().querySelector('video'), null);
      assert.equal(camera.stopped, 1);
      assert.ok(currentForm().querySelector('img'));
      await submit();
      assert.match(f().noteWrites[0].note.photoPath, /^garden-a\//);
    },
  ));

test('a camera that is refused says so, and a file can be chosen instead', () =>
  withCamera(
    () => Promise.reject(new Error('NotAllowedError')),
    async () => {
      await newNote();
      await click('Take photo');
      assert.notEqual(alerts(), '');
      assert.equal(button('Capture photo'), undefined);
      await click('Close camera');
      await choose(picture());
      await submit();
      assert.match(f().noteWrites[0].note.photoPath, /^garden-a\//);
    },
  ));

test('a camera that answers after it was closed is let go at once', async () => {
  let answer;
  await withCamera(
    (media) => new Promise((resolve) => (answer = () => resolve(media))),
    async (camera) => {
      await newNote();
      await click('Take photo');
      await click('Close camera');
      await act(async () => answer());
      assert.equal(camera.stopped, 1);
    },
  );
});

const photoNote = {
  id: 'note-photo',
  version: 1,
  target: { kind: 'garden' },
  observedOn: '2026-03-01',
  createdAt: '2026-03-01T08:00:00.000Z',
  body: 'First tomato',
  category: 'observation',
  photoPath: 'garden-a/photo-1',
};

test('a saved photo is downloaded once, however often it is shown', async () => {
  await open({ notes: [structuredClone(photoNote)] });
  const shown = () => document.querySelector('img[alt="Photo attached to note"]');
  await click('Notes');
  assert.ok(shown());
  await click('Back to garden');
  assert.equal(shown(), null);
  await click('Notes');
  assert.ok(shown());
  assert.equal(f().photoDownloads, 1);
});
