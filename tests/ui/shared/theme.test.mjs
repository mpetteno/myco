import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { pathToFileURL } from 'node:url';

import { JSDOM } from 'jsdom';

import { buildModule, cleanupModules } from '../../support/loader.mjs';
import { act, createElement, render as mount, unmount } from '../../support/ui/dom.mjs';

const file = await buildModule('tests/ui/shared/theme-modules.ts', 'theme', {
  external: ['react', 'react/jsx-runtime'],
});

let version = 0;

after(cleanupModules);

const fresh = () => import(`${pathToFileURL(file).href}?instance=${version++}`);

function matchMedia(dark) {
  let matches = dark;
  const listeners = new Set();
  window.matchMedia = () => ({
    get matches() {
      return matches;
    },
    addEventListener(type, listener) {
      listeners.add(listener);
    },
  });
  return async (next) => {
    matches = next;
    await act(async () => listeners.forEach((listener) => listener()));
  };
}

async function render(module) {
  function CanvasTheme() {
    const dark = module.useDarkMode();
    return createElement(
      'output',
      { 'data-testid': 'canvas-theme', 'data-theme': dark ? 'dark' : 'light' },
      module.canvasPalette(dark).bed,
    );
  }
  await mount(createElement('div', null, createElement(module.ThemeToggle), createElement(CanvasTheme)));
}

const click = async (label) => {
  const button = document.querySelector(`button[aria-label="${label}"]`);
  assert.ok(button);
  await act(async () => button.click());
};

function expectTheme(theme) {
  assert.equal(document.documentElement.dataset.theme, theme);
  assert.equal(document.documentElement.style.colorScheme, theme);
  assert.equal(document.querySelector('[data-testid="canvas-theme"]').dataset.theme, theme);
}

test('system preference, manual toggle and reload keep the interface and canvas in the same theme', async () => {
  window.localStorage.clear();
  const system = matchMedia(true);
  let module = await fresh();
  await render(module);
  expectTheme('dark');
  await system(false);
  expectTheme('light');
  await click('Switch to dark mode');
  expectTheme('dark');
  assert.equal(window.localStorage.getItem('myco-theme'), 'dark');
  await system(true);
  await system(false);
  expectTheme('dark');
  await unmount();
  module = await fresh();
  await render(module);
  expectTheme('dark');
  assert.equal(document.querySelector('meta[name="theme-color"]').content, '#28221c');
  await click('Switch to light mode');
  expectTheme('light');
  assert.equal(window.localStorage.getItem('myco-theme'), 'light');
  assert.equal(document.querySelector('meta[name="theme-color"]').content, '#fffcf6');
  await act(async () => {
    window.localStorage.setItem('myco-theme', 'dark');
    window.dispatchEvent(new window.StorageEvent('storage', { key: 'myco-theme', newValue: 'dark' }));
  });
  expectTheme('dark');
});

test('invalid preferences follow the device, and blocked storage still permits toggling', async () => {
  window.localStorage.setItem('myco-theme', 'invalid');
  matchMedia(false);
  const module = await fresh();
  await render(module);
  expectTheme('light');
  const prototype = window.Storage.prototype,
    get = prototype.getItem,
    set = prototype.setItem;
  try {
    prototype.getItem = () => {
      throw Error('Storage unavailable');
    };
    prototype.setItem = () => {
      throw Error('Storage unavailable');
    };
    const isolated = await fresh();
    await render(isolated);
    expectTheme('light');
    await click('Switch to dark mode');
    expectTheme('dark');
  } finally {
    prototype.getItem = get;
    prototype.setItem = set;
  }
});

// The round button and the three choices of the theme, on a light device with nothing chosen: answers the device, what the choices show, how to make one and the theme of the page.
async function themeChoices() {
  window.localStorage.clear();
  const system = matchMedia(false);
  const module = await fresh();
  await mount(
    createElement(
      module.I18nProvider,
      { locale: 'en' },
      createElement(module.ThemeToggle),
      createElement(module.ThemeOptions),
    ),
  );
  const group = () => document.querySelector('[role="group"][aria-label="Theme"]');
  return {
    system,
    choices: () =>
      [...group().querySelectorAll('button')].map((item) => [item.textContent, item.getAttribute('aria-pressed')]),
    choose: (name) =>
      act(async () => [...group().querySelectorAll('button')].find((item) => item.textContent === name).click()),
    theme: () => document.documentElement.dataset.theme,
  };
}

test('with no theme chosen the choice is Same as device', async () => {
  const { choices } = await themeChoices();
  assert.deepEqual(choices(), [
    ['Light', 'false'],
    ['Dark', 'false'],
    ['Same as device', 'true'],
  ]);
});

test('a theme chosen is the theme of the page, kept for the next visit', async () => {
  const { choose, theme } = await themeChoices();
  await choose('Dark');
  assert.equal(theme(), 'dark');
  assert.equal(window.localStorage.getItem('myco-theme'), 'dark');
});

test('a theme chosen as the device follows it again, and the stored choice is gone', async () => {
  const { system, choose, theme } = await themeChoices();
  await choose('Dark');
  await system(true);
  await choose('Light');
  assert.equal(theme(), 'light');
  await choose('Same as device');
  assert.equal(theme(), 'dark', 'the device is dark');
  assert.equal(window.localStorage.getItem('myco-theme'), null);
  await system(false);
  assert.equal(theme(), 'light', 'and is followed again');
});

test('the round button is a choice of the theme too', async () => {
  const { choices } = await themeChoices();
  await click('Switch to dark mode');
  assert.deepEqual(
    choices(),
    [
      ['Light', 'false'],
      ['Dark', 'true'],
      ['Same as device', 'false'],
    ],
    'the round button is a choice too',
  );
});

test('a theme given up in another tab leaves Same as device chosen in this one', async () => {
  const { choices, choose } = await themeChoices();
  await choose('Dark');
  await act(async () => {
    window.localStorage.removeItem('myco-theme');
    window.dispatchEvent(new window.StorageEvent('storage', { key: 'myco-theme', newValue: null }));
  });
  assert.deepEqual(
    choices().map(([, pressed]) => pressed),
    ['false', 'false', 'true'],
    'as chosen in another tab',
  );
});

test('main natural-palette text and button combinations retain readable contrast in both modes', () => {
  const css = readFileSync('src/app/styles.css', 'utf8');
  const colors = Object.fromEntries(
    [...css.matchAll(/--color-([a-z]+(?:-\d+)?): (#[a-f\d]+)/g)].map((match) => [match[1], match[2]]),
  );
  const luminance = (hex) =>
    [1, 3, 5]
      .map((index) => parseInt(hex.slice(index, index + 2), 16) / 255)
      .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
      .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
  for (const [foreground, background] of [
    ['stone-900', 'white'],
    ['stone-600', 'white'],
    ['stone-400', 'stone-900'],
    ['white', 'green-800'],
    ['green-950', 'green-500'],
    ['white', 'red-600'],
    ['red-700', 'red-50'],
    ['red-400', 'red-950'],
    ['blue-700', 'blue-50'],
    ['blue-300', 'blue-950'],
  ]) {
    const [low, high] = [luminance(colors[foreground]), luminance(colors[background])].sort((a, b) => a - b);
    assert.ok((high + 0.05) / (low + 0.05) >= 4.5, `${foreground} on ${background}`);
  }
});

test('the outline of a field, plain and invalid, stands out from the page in both themes', () => {
  const css = readFileSync('src/app/styles.css', 'utf8');
  const colors = Object.fromEntries(
    [...css.matchAll(/--color-([a-z]+(?:-\d+)?): (#[a-f\d]+)/g)].map((match) => [match[1], match[2]]),
  );
  const luminance = (hex) =>
    [1, 3, 5]
      .map((index) => parseInt(hex.slice(index, index + 2), 16) / 255)
      .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
      .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
  const box = /export const fieldBox =\s*'([^']+)'/.exec(readFileSync('src/shared/ui/classNames.ts', 'utf8'))?.[1];
  assert.ok(box, 'classNames.ts names the box of a field');
  const classes = box.split(' ');
  // The colour a class with this prefix sets; a theme without its own class takes the light one.
  const border = (prefix) => classes.find((name) => name.startsWith(`${prefix}border-`))?.slice(prefix.length + 7);
  const outlines = {
    light: [border(''), border('aria-invalid:')],
    dark: [border('dark:') ?? border(''), border('dark:aria-invalid:') ?? border('aria-invalid:')],
  };
  // A field is white on a white or stone-50 page, and stone-950 on a stone-950 or stone-900 one.
  const pages = { light: ['white', 'stone-50'], dark: ['stone-950', 'stone-900'] };
  for (const theme of ['light', 'dark'])
    for (const outline of outlines[theme])
      for (const page of pages[theme]) {
        assert.ok(colors[outline], `${theme}: the outline colour "${outline}" is a theme colour`);
        const [low, high] = [luminance(colors[outline]), luminance(colors[page])].sort((a, b) => a - b);
        assert.ok((high + 0.05) / (low + 0.05) >= 3, `${outline} on ${page}`);
      }
});

test('small grey text and the danger button read well in both themes', () => {
  const css = readFileSync('src/app/styles.css', 'utf8');
  const colors = Object.fromEntries(
    [...css.matchAll(/--color-([a-z]+(?:-\d+)?): (#[a-f\d]+)/g)].map((match) => [match[1], match[2]]),
  );
  const luminance = (hex) =>
    [1, 3, 5]
      .map((index) => parseInt(hex.slice(index, index + 2), 16) / 255)
      .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
      .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
  const contrast = (first, second) => {
    const [low, high] = [luminance(colors[first]), luminance(colors[second])].sort((a, b) => a - b);
    return (high + 0.05) / (low + 0.05);
  };
  const faint = /export const faintText = '([^']+)'/.exec(readFileSync('src/shared/ui/classNames.ts', 'utf8'))[1];
  const light = /(?:^| )text-(stone-\d+)/.exec(faint)[1],
    dark = /dark:text-(stone-\d+)/.exec(faint)?.[1] ?? light;
  assert.ok(contrast(light, 'stone-50') >= 4.5, `${light} on the light panel`);
  assert.ok(contrast(dark, 'stone-900') >= 4.5, `${dark} on the dark panel`);
  const danger = /danger: `([^`]+)`/.exec(readFileSync('src/shared/ui/Button.tsx', 'utf8'))[1];
  for (const [, fill] of danger.matchAll(/bg-(red-\d+)/g))
    assert.ok(contrast('white', fill) >= 4.5, `white on ${fill}`);
});

test('saved and system palettes are applied by the page before React starts', () => {
  const html = readFileSync('index.html', 'utf8');
  for (const [saved, system, expected] of [
    ['dark', false, 'dark'],
    ['light', true, 'light'],
    [null, true, 'dark'],
    ['invalid', false, 'light'],
  ]) {
    const page = new JSDOM(html, {
      url: 'http://localhost/',
      runScripts: 'dangerously',
      beforeParse(window) {
        window.matchMedia = () => ({ matches: system });
        if (saved) window.localStorage.setItem('myco-theme', saved);
      },
    });
    assert.equal(page.window.document.documentElement.dataset.theme, expected);
    assert.equal(page.window.document.documentElement.style.colorScheme, expected);
    page.window.close();
  }
});
