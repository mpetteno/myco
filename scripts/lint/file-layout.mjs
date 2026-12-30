/*
 * Oxlint plugin for how a file is laid out, which no built-in rule covers.
 * - header-comment: a file header is one plain block comment, not a doc comment.
 * - doc-comment: a doc comment only where an editor shows it on hover (an export, a member
 *   of a type, class or object); every other comment is a line comment.
 * - blank-lines: a blank line around every top-level declaration that spans several lines.
 * - file-order: values and types, then the exports, then the private helpers.
 * - hook-order: in a component or hook, state and refs, then memos, then effects.
 * The first three fix what they find. See docs/code-style.md, "Inside a file".
 */

// Comments that instruct a tool, not the reader. They stay as they are.
const directive = /^\s*(?:oxlint-|eslint-|@ts-|deno-|prettier-|#__|@__)/;

// Declarations whose comment an editor shows on hover.
const hoverTargets = new Set([
  'ExportNamedDeclaration',
  'ExportDefaultDeclaration',
  'TSPropertySignature',
  'TSMethodSignature',
  'TSIndexSignature',
  'TSEnumMember',
  'Property',
  'PropertyDefinition',
  'MethodDefinition',
]);

// Only an export gets its line comment turned into a doc comment. Inside a type or an object
// a line comment is often the title of the members below it, not the description of the first.
const lineToDocTargets = new Set(['ExportNamedDeclaration', 'ExportDefaultDeclaration']);

// Line and column helpers over the text of a file.
function textIndex(text) {
  const starts = [0];
  for (let index = 0; index < text.length; index++) if (text[index] === '\n') starts.push(index + 1);
  const lineOf = (offset) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (starts[middle] <= offset) low = middle;
      else high = middle - 1;
    }
    return low;
  };
  return { lineOf, lineStart: (offset) => starts[lineOf(offset)] };
}

// The offset of the first character after `offset` that is not white space.
function nextCode(text, offset) {
  let index = offset;
  while (index < text.length && /\s/.test(text[index])) index++;
  return index;
}

const newlinesBetween = (text, from, to) => (text.slice(from, to).match(/\n/g) ?? []).length;

const ownLine = (text, comment) =>
  /^[ \t]*$/.test(text.slice(text.lastIndexOf('\n', comment.range[0] - 1) + 1, comment.range[0]));

const isDoc = (comment) => comment.type === 'Block' && comment.value.startsWith('*');

// Groups comments that sit on their own lines one under the other.
function commentGroups(text, comments) {
  const groups = [];
  for (const comment of comments) {
    const last = groups.at(-1);
    const previous = last?.at(-1);
    const joins =
      previous &&
      previous.type === 'Line' &&
      comment.type === 'Line' &&
      ownLine(text, comment) &&
      newlinesBetween(text, previous.range[1], comment.range[0]) === 1;
    if (joins) last.push(comment);
    else groups.push([comment]);
  }
  return groups;
}

// The lines a comment says, without its markers.
function commentLines(group) {
  if (group[0].type === 'Line') return group.map((comment) => comment.value.replace(/^ /, ''));
  const lines = group[0].value
    .replace(/^\*/, '')
    .split('\n')
    .map((line) => line.replace(/^\s*\* ?/, '').replace(/\s+$/, ''));
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines.at(-1).trim()) lines.pop();
  return lines.map((line) => line.replace(/^ /, ''));
}

// A comment that holds */ cannot become a block comment: the first */ would end it.
const blockable = (lines) => !lines.some((line) => line.includes('*/'));

function blockComment(lines, indent, opening) {
  if (lines.length === 1) return `${opening} ${lines[0]} */`;
  return [opening, ...lines.map((line) => (line ? ` * ${line}` : ' *')), ' */'].join(`\n${indent}`);
}

const lineComments = (lines, indent) => lines.map((line) => (line ? `// ${line}` : '//')).join(`\n${indent}`);

// What the plugin rules share about one file: its comments, its header and what each comment sits on.
function analyse(context, starts) {
  const text = context.sourceCode.text;
  const comments = context.sourceCode.getAllComments();
  const groups = commentGroups(text, comments);
  const begin = text.startsWith('#!') ? text.indexOf('\n') + 1 : 0;
  // A comment sits on the declaration that follows it with no blank line in between.
  const target = (group) => {
    const end = group.at(-1).range[1];
    const next = nextCode(text, end);
    return newlinesBetween(text, end, next) <= 1 ? starts.get(next) : undefined;
  };
  const first = groups[0];
  let header;
  if (first && first[0].range[0] === begin && !directive.test(first[0].value)) {
    const end = first.at(-1).range[1];
    const next = nextCode(text, end);
    const following = starts.get(next);
    if (next >= text.length || newlinesBetween(text, end, next) > 1 || following?.type === 'ImportDeclaration')
      header = first;
  }
  return { text, groups, header, target };
}

// The nodes a comment can sit on, by where they start: imports, for the header, and the
// declarations that hover shows. A comment on anything else sits on nothing that hover shows.
function visitAll(starts, onExit) {
  const record = (node) => {
    // The outermost node that starts at an offset wins: `export function` over `function`.
    if (!starts.has(node.range[0])) starts.set(node.range[0], node);
  };
  const types = ['ImportDeclaration', ...hoverTargets];
  return { ...Object.fromEntries(types.map((type) => [type, record])), 'Program:exit': onExit };
}

const headerComment = {
  meta: { type: 'layout', fixable: 'code' },
  create(context) {
    const starts = new Map();
    return visitAll(starts, () => {
      const { header } = analyse(context, starts);
      if (!header) return;
      if (header.length === 1 && header[0].type === 'Block' && !isDoc(header[0])) return;
      const lines = commentLines(header);
      context.report({
        loc: header[0].loc,
        message: 'Write the file header as one /* … */ block.',
        fix: blockable(lines)
          ? (fixer) =>
              fixer.replaceTextRange([header[0].range[0], header.at(-1).range[1]], blockComment(lines, '', '/*'))
          : undefined,
      });
    });
  },
};

const docComment = {
  meta: { type: 'layout', fixable: 'code' },
  create(context) {
    const starts = new Map();
    return visitAll(starts, () => {
      const { text, groups, header, target } = analyse(context, starts);
      for (const group of groups) {
        if (group === header || group.some((comment) => directive.test(comment.value))) continue;
        const first = group[0];
        if (!ownLine(text, first)) continue;
        const indent = text.slice(text.lastIndexOf('\n', first.range[0] - 1) + 1, first.range[0]);
        const range = [first.range[0], group.at(-1).range[1]];
        const on = target(group);
        if (isDoc(first)) {
          if (on && hoverTargets.has(on.type)) continue;
          if (/(^|\s)@\w/.test(first.value)) continue;
          context.report({
            loc: first.loc,
            message: 'Hover shows no comment here: write it with //.',
            fix: (fixer) => fixer.replaceTextRange(range, lineComments(commentLines(group), indent)),
          });
        } else if (first.type === 'Line' && on && lineToDocTargets.has(on.type)) {
          const lines = commentLines(group);
          context.report({
            loc: first.loc,
            message: 'Write the comment of an export as /** … */, so that hover shows it.',
            fix: blockable(lines)
              ? (fixer) => fixer.replaceTextRange(range, blockComment(lines, indent, '/**'))
              : undefined,
          });
        }
      }
    });
  },
};

const blankLines = {
  meta: { type: 'layout', fixable: 'whitespace' },
  create(context) {
    const starts = new Map();
    return visitAll(starts, () => {
      const { text, groups, header } = analyse(context, starts);
      const { lineOf, lineStart } = textIndex(text);
      const body = context.sourceCode.ast.body;
      // The comment that sits on a statement belongs to it.
      const leading = new Map();
      for (const group of groups) {
        if (group === header || !ownLine(text, group[0])) continue;
        const end = group.at(-1).range[1];
        const next = nextCode(text, end);
        if (newlinesBetween(text, end, next) <= 1) leading.set(next, group[0].range[0]);
      }
      const startOf = (statement) => leading.get(statement.range[0]) ?? statement.range[0];
      // A declaration whose code spans lines stands apart. One-line declarations may stay together
      // under one comment, but one with a comment of its own starts a new group.
      const spans = (statement) => lineOf(statement.range[1]) > lineOf(statement.range[0]);
      const commented = (statement) => leading.has(statement.range[0]);
      const needsBlank = (after, from) => {
        const to = startOf(after);
        if (newlinesBetween(text, from, to) > 1) return;
        context.report({
          loc: after.loc,
          message: 'Leave a blank line between top-level declarations.',
          fix: (fixer) => fixer.insertTextBeforeRange([lineStart(to), lineStart(to)], '\n'),
        });
      };
      if (header && body[0]) needsBlank(body[0], header.at(-1).range[1]);
      for (let index = 1; index < body.length; index++) {
        const before = body[index - 1];
        const after = body[index];
        if (before.type === 'ImportDeclaration' && after.type === 'ImportDeclaration') continue;
        if (!spans(before) && !spans(after) && !commented(after)) continue;
        needsBlank(after, before.range[1]);
      }
    });
  },
};

const isFunction = (node) => /^(?:ArrowFunctionExpression|Function(?:Expression|Declaration))$/.test(node?.type);

// Where a top-level statement belongs: 1 values and types, 2 exports, 3 private helpers, 0 anywhere.
function rankOf(statement) {
  const exported = statement.type === 'ExportNamedDeclaration' || statement.type === 'ExportDefaultDeclaration';
  const declaration = exported ? statement.declaration : statement;
  if (!declaration) return 0;
  switch (declaration.type) {
    case 'TSTypeAliasDeclaration':
    case 'TSInterfaceDeclaration':
    case 'TSEnumDeclaration':
    case 'TSModuleDeclaration':
      return 1;
    case 'VariableDeclaration':
      if (!declaration.declarations.some((item) => isFunction(item.init))) return 1;
      return exported ? 2 : 3;
    case 'FunctionDeclaration':
    case 'ClassDeclaration':
    case 'TSDeclareFunction':
      return exported ? 2 : 3;
    default:
      return 0;
  }
}

const orderMessages = {
  1: 'Declare constants and types above the functions.',
  2: 'Put the exports above the private helpers.',
};

const fileOrder = {
  meta: { type: 'suggestion' },
  create(context) {
    return {
      Program(node) {
        let highest = 0;
        for (const statement of node.body) {
          const rank = rankOf(statement);
          if (!rank) continue;
          if (rank < highest) context.report({ node: statement, message: orderMessages[rank] });
          highest = Math.max(highest, rank);
        }
      },
    };
  },
};

const hookRanks = {
  useState: 1,
  useReducer: 1,
  useRef: 1,
  useId: 1,
  useSyncExternalStore: 1,
  useActionState: 1,
  useOptimistic: 1,
  useMemo: 2,
  useCallback: 2,
  useDeferredValue: 2,
  useTransition: 2,
  useEffect: 3,
  useLayoutEffect: 3,
  useInsertionEffect: 3,
  useImperativeHandle: 3,
  useEffectEvent: 3,
};

const hookNames = { 1: 'state and refs', 2: 'memos', 3: 'effects' };

// The statement of a component's or hook's body that holds `call`, when no other function lies between.
function bodyStatementOf(call) {
  let node = call;
  while (node.parent && !isFunction(node.parent)) {
    const owner = node.parent.parent;
    const name = owner?.id?.name ?? (owner?.parent?.type === 'VariableDeclarator' ? owner.parent.id.name : '');
    if (node.parent.type === 'BlockStatement' && isFunction(owner))
      return /^(?:[A-Z]|use[A-Z0-9])/.test(name) ? { owner, statement: node } : undefined;
    node = node.parent;
  }
  return undefined;
}

const hookOrder = {
  meta: { type: 'suggestion' },
  create(context) {
    // The highest rank met so far in each component or hook. Calls arrive in the order they are written.
    const highestIn = new WeakMap();
    return {
      CallExpression(call) {
        const callee = call.callee.type === 'MemberExpression' ? call.callee.property : call.callee;
        const hook = /^use[A-Z]/.test(callee.name ?? '') ? callee.name : undefined;
        const place = hook && bodyStatementOf(call);
        if (!place) return;
        const { owner, statement } = place;
        const highest = highestIn.get(owner) ?? 0;
        const rank = hookRanks[hook];
        if (rank === undefined) {
          // Context and custom hooks go anywhere before the effects.
          if (highest === 3) context.report({ node: statement, message: `Call ${hook} above the effects.` });
          return;
        }
        if (rank < highest)
          context.report({
            node: statement,
            message: `Call ${hook} above the ${hookNames[highest]}: state and refs, then memos, then effects.`,
          });
        highestIn.set(owner, Math.max(highest, rank));
      },
    };
  },
};

const plugin = {
  meta: { name: 'file-layout' },
  rules: {
    'header-comment': headerComment,
    'doc-comment': docComment,
    'blank-lines': blankLines,
    'file-order': fileOrder,
    'hook-order': hookOrder,
  },
};

/** Oxlint loads a plugin through its default export. */
export default plugin;
