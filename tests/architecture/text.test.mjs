/*
 * Words a person reads live in the message files (src/shared/i18n/messages)
 * and in the guide's content files. This test reads src and names text written
 * anywhere else: a sentence in a string, a text attribute with literal words, or
 * words between tags. See docs/localization.md, "Text stays in the message files".
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url).pathname;
const catalogs = /^src\/(?:shared\/i18n\/messages\/|features\/guide\/utils\/guideContent\.)/;
const comment = /^\s*(?:\/\/|\/\*|\*)/;
const literal = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g;

// A sentence starts with a capitalised word and goes on for at least two more.
const sentence = /^[A-Z][a-z]+[a-z,']* [a-z0-9'’{}$().,-]+ [A-Za-z0-9'’{}$().,: -]+/;

// Capitalised words in a row are a name, not a sentence.
const properName = /^[A-Z][A-Za-z]+(?: [A-Z][a-z]+)+$/;

// A message for the log, not for a person: the direct argument of a built-in error.
const technical = /new (?:Error|RangeError|TypeError)\(\s*$/;

const textAttribute =
  /\b(?:label|title|aria-label|placeholder|alt|description)=(?:"([^"]*[A-Za-z][^"]*)"|'([^']*[A-Za-z][^']*)')/g;

const betweenTags = /(?<=[\w"'}/])>\s*([A-Za-z][A-Za-z ,.'’!?:-]*)<(?=[/A-Za-z])/g;
const wordsOnTheirOwnLine = /^\s*([A-Z][a-z]+(?: [A-Za-z][a-z,'’-]*)*[.!?:]?)\s*$/;

// Written the same in every language: the app's name, each language in its own
// words, and unit symbols.
const untranslated = new Set(['Myco', 'English', 'Italiano', 'cm', 'g', 'kg']);

function sources(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) ? [relative(root, path)] : [];
  });
}

function sentences(line, previousLine) {
  return [...line.matchAll(literal)]
    .filter((match) => {
      const text = match[1] ?? match[2] ?? match[3] ?? '';
      const before = line.slice(0, match.index);
      return sentence.test(text) && !properName.test(text) && !technical.test(before.trim() ? before : previousLine);
    })
    .map((match) => match[0]);
}

function markupWords(line) {
  const found = [
    ...[...line.matchAll(textAttribute)].map((match) => match[0]),
    ...[...line.matchAll(betweenTags)].map((match) => match[1].trim()),
    ...(wordsOnTheirOwnLine.exec(line)?.slice(1) ?? []),
  ];
  return found.filter((text) => !untranslated.has(text));
}

/** Text for a person that is written outside the message files, as `path:line text`. */
export function strayText(files = sources(join(root, 'src')), read = (path) => readFileSync(join(root, path), 'utf8')) {
  return files
    .filter((path) => !catalogs.test(path))
    .flatMap((path) => {
      const lines = read(path).split('\n');
      return lines.flatMap((line, index) => {
        if (comment.test(line)) return [];
        const found = [...sentences(line, lines[index - 1] ?? ''), ...(path.endsWith('.tsx') ? markupWords(line) : [])];
        return found.map((text) => `${path}:${index + 1} ${text}`);
      });
    });
}

test('text for a person is written only in the message files and the guide', () => {
  assert.deepEqual(
    strayText(),
    [],
    'Add a message to src/shared/i18n/messages and use its key: t(key) in a component, dataError(key) for a failure.',
  );
});

test('the check catches sentences, literal text attributes and words between tags', () => {
  const files = {
    'src/features/x/xRepository.ts': [
      "if (code === '40001') return new DataError('conflict', { text: 'This garden changed in another session.' });",
      "if (!data) throw new Error('The request returned no rows.');",
      'throw new RangeError(',
      "  'Months must be between 1 and 12.',",
      ');',
      "return dataError('editor.connection');",
    ].join('\n'),
    'src/domain/x/rules.ts': [
      '// Keep the bed inside the garden.',
      "if (!inside) return 'Keep the bed inside the garden.';",
      "const section = { key: 'plant_depths', label: 'Planting depths' };",
      "return count > limit ? 'editor.areaLimit' : null;",
    ].join('\n'),
    'src/features/x/Form.tsx': [
      '<TextField id="email" label="Email" className="mt-2 w-full" />',
      '<TextField id="name" label={t(\'x.name\')} />',
      '<p className="text-sm">Saved</p>',
      '<p>',
      '  Changes are saved as you work.',
      '</p>',
      "<p>{rows.filter((row) => row.count > limit).length < 2 ? t('x.one') : t('x.many')}</p>",
    ].join('\n'),
    'src/features/x/Menu.tsx': '<span>\n  Myco\n</span>\n<option value="it">Italiano</option>',
    'src/shared/i18n/messages/xMessages.ts': "'x.saved': 'Changes are saved as you work.',",
    'src/shared/i18n/en.ts': "'x.name': 'Name of the garden',",
    'src/features/guide/utils/guideContent.en.ts': "body: 'Draw the beds first, then add areas.',",
  };
  assert.deepEqual(
    strayText(Object.keys(files), (path) => files[path]),
    [
      "src/features/x/xRepository.ts:1 'This garden changed in another session.'",
      "src/domain/x/rules.ts:2 'Keep the bed inside the garden.'",
      'src/features/x/Form.tsx:1 label="Email"',
      'src/features/x/Form.tsx:3 Saved',
      'src/features/x/Form.tsx:5 Changes are saved as you work.',
      "src/shared/i18n/en.ts:1 'Name of the garden'",
    ],
  );
});
