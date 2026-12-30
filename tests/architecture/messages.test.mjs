/*
 * The message files hold one message per key, in English and in Italian, and
 * every message is used. This test reads those files and src and names: a key
 * no code names, a key missing in one language, a key defined twice, a key in
 * the file of another namespace, and a key built from a template string, which
 * would hide its use from this test. It also names a setter whose argument holds worded text (`t`, `errorText`,
 * `messageText` or `english`) and a state named as a message that is kept as
 * text, so a message shown is worded again after a language switch.
 * See docs/localization.md, "Fixed frontend messages" and "Text stays in the
 * message files".
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url).pathname;
const isMessages = (path) => path.startsWith('src/shared/i18n/messages/');

// An exported object of messages; the Italian ones are named italian….
const block = /^export const (\w+)[^=]*= \{\n([\s\S]*?)\n\}/gm;
const keyLine = /^\s{2}'([^']+)':/gm;
const builtKey = /\b(?:t|english|dataError)\(\s*`[^`]*\$\{/;

// A setter's call, whose argument is read to its closing parenthesis.
const setterCall = /\bset[A-Z]\w*\(/g;

// A translator's call, or the words of a failure or a message.
const translated = /(?<![\w.])(?:t|errorText|messageText|english)\(/;

// A message kept in a state that holds text: a string, or an object with a text.
const stringMessage =
  /\[(\w*(?:[Ee]rror|[Mm]essage|[Nn]otice|[Ss]tatus|[Pp]roblem|[Ff]eedback)), set\w+\] = useState(?:<string>)?\((?:''|\{ text: '')/g;

function sources(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) ? [relative(root, path)] : [];
  });
}

const readAll = (paths) => Object.fromEntries(paths.map((path) => [path, readFileSync(join(root, path), 'utf8')]));

/** What is wrong with the message files, given the text of every file in src by path. */
export function messageProblems(files = readAll(sources(join(root, 'src')))) {
  const languages = { English: new Map(), Italian: new Map() };
  const problems = [];
  for (const [path, text] of Object.entries(files).filter(([path]) => isMessages(path))) {
    const namespace = /(\w+)Messages\.ts$/.exec(path)?.[1];
    for (const [, name, body] of text.matchAll(block)) {
      const language = name.startsWith('italian') ? 'Italian' : 'English';
      for (const [, key] of body.matchAll(keyLine)) {
        const first = languages[language].get(key);
        if (first) problems.push(`${key} is defined twice in ${language}: ${first} and ${name}`);
        else languages[language].set(key, name);
        if (key.split('.')[0] !== namespace) problems.push(`${key} belongs in ${key.split('.')[0]}Messages.ts`);
      }
    }
  }
  const code = Object.entries(files).filter(([path]) => !isMessages(path));
  const named = (key) => code.some(([, text]) => text.includes(`'${key}'`) || text.includes(`"${key}"`));
  return [
    ...problems,
    ...[...languages.English.keys()].filter((key) => !languages.Italian.has(key)).map((key) => `${key} has no Italian`),
    ...[...languages.Italian.keys()].filter((key) => !languages.English.has(key)).map((key) => `${key} has no English`),
    ...[...languages.English.keys()].filter((key) => !named(key)).map((key) => `${key} is used by no code`),
    ...code.flatMap(([path, text]) =>
      text
        .split('\n')
        .flatMap((line, index) => (builtKey.test(line) ? [`${path}:${index + 1} builds a key from a template`] : [])),
    ),
  ];
}

test('every message is used, exists in both languages and is defined once, in the file of its namespace; no key is built from a template', () => {
  assert.deepEqual(
    messageProblems(),
    [],
    'Delete a message nothing uses. Map a value to its key with a table: see activityTypeLabels in activities.ts.',
  );
});

test('the check catches unused, untranslated, repeated, misplaced and built keys', () => {
  const files = {
    'src/shared/i18n/messages/xMessages.ts': [
      'export const xMessages = {',
      "  'x.saved': 'Saved',",
      "  'x.unused': 'Nobody shows this',",
      "  'x.onlyEnglish': 'Only English',",
      "  'x.long':",
      "    'A longer message on its own line.',",
      '} as const;',
      '',
      'export const italianXMessages: Record<string, string> = {',
      "  'x.saved': 'Salvato',",
      "  'x.unused': 'Nessuno lo mostra',",
      "  'x.long': 'Un messaggio più lungo.',",
      "  'x.onlyItalian': 'Solo italiano',",
      '};',
    ].join('\n'),
    'src/shared/i18n/messages/yMessages.ts': [
      'export const yMessages = {',
      "  'x.saved': 'Saved again',",
      '} as const;',
    ].join('\n'),
    'src/features/x/Panel.tsx': [
      "<p>{t('x.saved')}</p>",
      "<p>{t(done ? 'x.long' : 'x.onlyEnglish')}</p>",
      '<p>{t(`x.status.${status}`)}</p>',
      '<p>{t(statusLabels[status])}</p>',
    ].join('\n'),
  };
  assert.deepEqual(messageProblems(files), [
    'x.saved is defined twice in English: xMessages and yMessages',
    'x.saved belongs in xMessages.ts',
    'x.onlyEnglish has no Italian',
    'x.onlyItalian has no English',
    'x.unused is used by no code',
    'src/features/x/Panel.tsx:3 builds a key from a template',
  ]);
});

/** Where a screen keeps a message as text in its state, given the text of every file in src by path. */
export function keptTranslations(files = readAll(sources(join(root, 'src')))) {
  const line = (text, index) => text.slice(0, index).split('\n').length;
  return Object.entries(files)
    .filter(([path]) => !isMessages(path))
    .flatMap(([path, text]) => [
      ...[...text.matchAll(setterCall)]
        .filter((found) => translated.test(argument(text, found.index + found[0].length)))
        .map((found) => `${path}:${line(text, found.index)} sets translated text`),
      ...[...text.matchAll(stringMessage)].map(
        (found) => `${path}:${line(text, found.index)} keeps ${found[1]} as text`,
      ),
    ]);
}

// The text of a call's argument, from `start` to the parenthesis that closes it.
function argument(text, start) {
  let depth = 1,
    end = start;
  for (; end < text.length && depth; end += 1) depth += text[end] === '(' ? 1 : text[end] === ')' ? -1 : 0;
  return text.slice(start, end - 1);
}

test('a screen keeps a message as its key or its failure, and words it while it draws', () => {
  assert.deepEqual(
    keptTranslations(),
    [],
    'Keep a Message or the DataError in state and translate it in the render, so a language switch rewords it.',
  );
});

test('the check catches translated setters and messages kept in string states', () => {
  const files = {
    'src/features/x/Panel.tsx': [
      "const [message, setMessage] = useState('');",
      "const [checkError, setCheckError] = useState<string>('');",
      "const [name, setName] = useState('');",
      'const [notice, setNotice] = useState<Message | null>(null);',
      "setMessage(t('x.saved'));",
      'setNotice(',
      '  errorText(failure, t),',
      ');',
      "setNotice({ key: 'x.saved' });",
      'setName(t.name);',
      "const [feedback, setFeedback] = useState({ text: '', error: false });",
      "setFeedback({ text: t('x.copied', { name: display(item) }), error: false });",
      'setName(format(item.name));',
      "const [problem, setProblem] = useState('');",
      "const [loadStatus, setLoadStatus] = useState<string>('');",
      "const [savedNotice, setSavedNotice] = useState('');",
      'setCheckError(messageText(t, checked.error));',
      "setProblem(english('x.saved'));",
      "setNotice(saved(entry) ? t('x.saved') : null);",
    ].join('\n'),
  };
  assert.deepEqual(keptTranslations(files), [
    'src/features/x/Panel.tsx:5 sets translated text',
    'src/features/x/Panel.tsx:6 sets translated text',
    'src/features/x/Panel.tsx:12 sets translated text',
    'src/features/x/Panel.tsx:17 sets translated text',
    'src/features/x/Panel.tsx:18 sets translated text',
    'src/features/x/Panel.tsx:19 sets translated text',
    'src/features/x/Panel.tsx:1 keeps message as text',
    'src/features/x/Panel.tsx:2 keeps checkError as text',
    'src/features/x/Panel.tsx:11 keeps feedback as text',
    'src/features/x/Panel.tsx:14 keeps problem as text',
    'src/features/x/Panel.tsx:15 keeps loadStatus as text',
    'src/features/x/Panel.tsx:16 keeps savedNotice as text',
  ]);
});
