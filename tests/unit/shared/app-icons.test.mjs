/*
 * The logo and the icons made from it (public/, docs/appearance.md "Logo"): every file the page,
 * the manifest and the app name is there, a picture has the size it is given as, and the drawings
 * hold nothing the hosted app's security headers refuse. The README's pictures of the app are held
 * here too.
 */

import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';

const page = readFileSync('index.html', 'utf8');
const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
const file = (address) => `public${address}`;

// The pictures the README shows, in its order.
const readmePictures = [...readFileSync('README.md', 'utf8').matchAll(/(?:src|srcset)="([^"]+)"/g)].map(
  ([, path]) => path,
);

// What the page links to as `rel`.
const linked = (rel) =>
  [...page.matchAll(/<link rel="([^"]+)" href="([^"]+)"/g)]
    .filter(([, name]) => name === rel)
    .map(([, , href]) => href);

// The width, the height and whether it has transparency, read from a PNG's first chunk.
function png(path) {
  const bytes = readFileSync(path);
  assert.equal(bytes.toString('latin1', 1, 4), 'PNG', path);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), transparent: [4, 6].includes(bytes[25]) };
}

// The sides of the pictures inside an ICO file.
function icoSizes(path) {
  const bytes = readFileSync(path);
  return Array.from({ length: bytes.readUInt16LE(4) }, (_, index) => bytes[6 + index * 16]);
}

test('the page names icons and a manifest that exist', () => {
  const addresses = [...linked('icon'), ...linked('apple-touch-icon'), ...linked('manifest')];
  assert.deepEqual(addresses, ['/favicon.ico', '/favicon.svg', '/apple-touch-icon.png', '/manifest.webmanifest']);
  for (const address of addresses) assert.ok(existsSync(file(address)), address);
});

test('the icon for older browsers holds the three small sizes', () => {
  assert.deepEqual(icoSizes('public/favicon.ico'), [16, 32, 48]);
});

test('the icon of an iPhone is 180 px and has no transparency, which iOS paints black', () => {
  assert.deepEqual(png('public/apple-touch-icon.png'), { width: 180, height: 180, transparent: false });
});

test('each icon of the manifest exists as a PNG of the size given', () => {
  for (const icon of manifest.icons) {
    const { width, height } = png(file(icon.src));
    assert.equal(`${width}x${height}`, icon.sizes, icon.src);
    assert.equal(icon.type, 'image/png', icon.src);
  }
});

test('the one icon of the manifest that may be cropped fills its shape', () => {
  assert.deepEqual(manifest.icons.map((icon) => icon.purpose).sort(), ['any', 'any', 'maskable']);
  for (const icon of manifest.icons)
    if (icon.purpose === 'maskable') assert.equal(png(file(icon.src)).transparent, false, icon.src);
});

test('the manifest has an icon of 192 px and an uncropped one of 512 px', () => {
  assert.ok(manifest.icons.some((icon) => icon.sizes === '192x192'));
  assert.ok(manifest.icons.some((icon) => icon.sizes === '512x512' && icon.purpose === 'any'));
});

test('added to a home screen Myco opens on its own, at its first page, in the colour of the light theme', () => {
  assert.equal(manifest.name, 'Myco');
  assert.equal(manifest.display, 'standalone');
  assert.deepEqual([manifest.id, manifest.start_url, manifest.scope], ['/', '/', '/']);
  assert.equal(manifest.theme_color, /<meta name="theme-color" content="([^"]+)"/.exec(page)[1]);
  // One description of Myco, the page's.
  assert.equal(manifest.description, /<meta name="description" content="([^"]+)"/.exec(page)[1]);
});

test("the README shows the logo with its name, in a picture for each of GitHub's themes", () => {
  const logos = readmePictures.filter((path) => path.includes('logo'));
  assert.deepEqual(logos, ['docs/images/myco-logo-dark.png', 'docs/images/myco-logo.png']);
  const [dark, light] = logos.map(png);
  assert.deepEqual(dark, light);
  // Shown at 220 px: a sharp screen draws two of its points for each.
  assert.ok(light.width >= 440, `${light.width}`);
});

test('the README shows pictures of the app that exist, sharp on a wide page and light to load', () => {
  const shown = readmePictures.filter((path) => !path.includes('logo'));
  assert.ok(shown.length > 0);
  for (const path of shown) {
    assert.match(path, /^docs\/images\/screenshot-[a-z]+\.png$/);
    // A README is up to 880 px wide: a sharp screen draws two of its points for each.
    assert.ok(png(path).width >= 1600, `${path}: ${png(path).width}`);
    assert.ok(statSync(path).size < 300_000, `${path}: ${statSync(path).size} bytes`);
  }
});

test('the drawings the app shows exist, are square and hold no style or script', () => {
  const shown = [...readFileSync('src/shared/ui/Logo.tsx', 'utf8').matchAll(/'(\/[\w-]+\.svg)'/g)].map(
    ([, address]) => address,
  );
  assert.deepEqual(shown.sort(), ['/favicon.svg', '/logo.svg']);
  for (const address of shown) {
    const svg = readFileSync(file(address), 'utf8');
    const [, width, height] = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
    assert.equal(width, height, address);
    assert.doesNotMatch(svg, /<style|style=|<script|\bon\w+=|href=/, address);
  }
});
