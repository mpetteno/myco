/*
 * What the React Compiler keeps between renders of a recorded bed: drawing a bed's plants runs
 * over every plant (about 18 ms for 20,000), so the bed's planting and the outcome's picked area
 * are kept while the bed, and the area, stay the same. Each file is compiled with the settings
 * of config/vite/react.ts, and the cache check in front of the call is read.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const babel = require('@babel/core');

const parserOpts = { plugins: ['typescript', 'jsx'] };

function compiled(path) {
  return babel.transformSync(readFileSync(path, 'utf8'), {
    filename: path,
    babelrc: false,
    configFile: false,
    parserOpts,
    plugins: [[require.resolve('babel-plugin-react-compiler'), { panicThreshold: 'all_errors' }]],
  }).code;
}

// For each call of `callee` in `path`, the values its cache check compares: none when it runs on every render.
function keptOn(path, callee) {
  const code = compiled(path);
  const calls = [];
  babel.traverse(babel.parseSync(code, { babelrc: false, configFile: false, sourceType: 'module', parserOpts }), {
    CallExpression(call) {
      if (call.node.callee.type !== 'Identifier' || call.node.callee.name !== callee) return;
      const check = call.findParent(
        (parent) => parent.isIfStatement() && /\$\[\d+\]/.test(source(code, parent.node.test)),
      );
      calls.push(check ? compared(code, check.node.test) : []);
    },
  });
  return calls;
}

// The right side of each `$[n] !== value` in a cache check.
function compared(code, node) {
  if (node.type === 'LogicalExpression') return [...compared(code, node.left), ...compared(code, node.right)];
  if (node.type === 'BinaryExpression' && node.operator === '!==') return [source(code, node.right)];
  return [];
}

const source = (code, node) => code.slice(node.start, node.end);

test(
  'the outcome keeps the picked area’s plants while the bed and the area stay the same',
  { todo: 'red: the compiler keeps the outcome layout (Stage 6)' },
  () => {
    assert.deepEqual(keptOn('src/features/actual-state/hooks/usePlantOutcome.ts', 'outcomeLayout'), [
      ['bed', 'state.area'],
    ]);
  },
);

test(
  'a recorded bed keeps its planting while the bed stays the same',
  { todo: 'red: the compiler keeps the bed planting (Stage 6)' },
  () => {
    assert.deepEqual(keptOn('src/features/actual-state/hooks/useRecordedBed.ts', 'previewPlanting'), [['bed']]);
  },
);
