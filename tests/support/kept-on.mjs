/*
 * What the React Compiler keeps between renders: a file is compiled with the settings of
 * config/vite/react.ts, and the cache check in front of a call is read.
 */

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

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

/** For each call of `callee` in `path`, the values its cache check compares: none when it runs on every render. */
export function keptOn(path, callee) {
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
