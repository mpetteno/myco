/*
 * Oxlint plugin for the React rules that no built-in rule covers: how many
 * props a component takes (props-type.mjs reads them), which props are packed
 * into an object, how many useState calls a component or hook holds, how long
 * a function beside or inside one may be, and which components may share a
 * file. .oxlintrc.json sets each rule's level.
 * See docs/code-style.md, "React".
 */

import { countProps } from './props-type.mjs';

const DEFAULT_MAX_PROPS = 8;
const DEFAULT_MAX_USE_STATE = 6;
const DEFAULT_MAX_HELPER_LINES = 30;
const DEFAULT_MAX_FUNCTION_LINES = 50;

const isComponentName = (name) => /^[A-Z]/.test(name ?? '');
const isHookName = (name) => /^use[A-Z0-9]/.test(name ?? '');

// `memo(…)` and `forwardRef(…)`, with `React.` or without: the function inside is the component.
const isComponentWrapper = (node) =>
  node?.type === 'CallExpression' &&
  /^(?:memo|forwardRef)$/.test(node.callee.type === 'MemberExpression' ? node.callee.property.name : node.callee.name);

// The name of a function: its own, or the one of the `const` it is, or that `memo(…)` of it is.
function functionName(node) {
  if (node.id?.name) return node.id.name;
  const parent = isComponentWrapper(node.parent) ? node.parent.parent : node.parent;
  return parent?.type === 'VariableDeclarator' && parent.id.type === 'Identifier' ? parent.id.name : undefined;
}

const optionsSchema = [
  { type: 'object', properties: { max: { type: 'integer', minimum: 0 } }, additionalProperties: false },
];

const maxProps = {
  meta: { type: 'suggestion', schema: optionsSchema },
  create(context) {
    const max = context.options[0]?.max ?? DEFAULT_MAX_PROPS;
    const components = [];

    function collect(node) {
      const name = functionName(node);
      if (isComponentName(name) && node.params.length > 0) components.push({ node, name });
    }

    return {
      FunctionDeclaration: collect,
      FunctionExpression: collect,
      ArrowFunctionExpression: collect,
      // Checked at the end, so a props type declared below its component is known.
      'Program:exit'(program) {
        const place = { file: context.filename, root: context.cwd };
        for (const { node, name } of components) {
          const { count, unreadable } = countProps(node, program, place);
          const message = unreadable
            ? `The props of component '${name}' cannot be counted: ${unreadable}. Write the props as a type of the app.`
            : `Component '${name}' takes ${count} props. Maximum allowed is ${max}.`;
          if (unreadable || count > max) context.report({ node: node.id ?? node, message });
        }
      },
    };
  },
};

// A prop whose value is an object written in the JSX packs several props into one, where no budget counts them.
const noObjectLiteralProps = {
  meta: { type: 'suggestion' },
  create(context) {
    const tagName = (name) =>
      name.type === 'JSXMemberExpression' ? `${tagName(name.object)}.${name.property.name}` : name.name;
    return {
      JSXAttribute(node) {
        if (node.value?.type !== 'JSXExpressionContainer' || node.value.expression.type !== 'ObjectExpression') return;
        const tag = tagName(node.parent.name);
        // A browser element takes `style` as an object, and so does a component that passes it on.
        if (/^[a-z]/.test(tag) || node.name.name === 'style') return;
        context.report({
          node,
          message: `'${node.name.name}' of ${tag} is an object built on the spot. Pass each value as a prop of its own.`,
        });
      },
    };
  },
};

const maxUseState = {
  meta: { type: 'suggestion', schema: optionsSchema },
  create(context) {
    const max = context.options[0]?.max ?? DEFAULT_MAX_USE_STATE;
    const functions = [];

    function enter(node) {
      functions.push({ node, name: functionName(node), count: 0 });
    }

    function exit() {
      const { node, name, count } = functions.pop();
      if (count <= max || !(isComponentName(name) || isHookName(name))) return;
      context.report({
        node: node.id ?? node,
        message: `'${name}' holds ${count} useState calls. Maximum allowed is ${max}.`,
      });
    }

    return {
      FunctionDeclaration: enter,
      FunctionExpression: enter,
      ArrowFunctionExpression: enter,
      'FunctionDeclaration:exit': exit,
      'FunctionExpression:exit': exit,
      'ArrowFunctionExpression:exit': exit,
      CallExpression(node) {
        const callee = node.callee;
        const called = callee.type === 'MemberExpression' ? callee.property.name : callee.name;
        // Hooks run at the top level of their component, so the innermost function owns the call.
        if (called === 'useState' && functions.length > 0) functions.at(-1).count += 1;
      },
    };
  },
};

// A component or a hook may be long, because its state and handlers live in it. A function inside
// one, and a plain function beside one, is held to the length of any other function. Lines are
// counted as the built-in max-lines-per-function counts them: no blank lines, no comment lines.
const maxFunctionLines = {
  meta: { type: 'suggestion', schema: optionsSchema },
  create(context) {
    const max = context.options[0]?.max ?? DEFAULT_MAX_FUNCTION_LINES;
    const { text } = context.sourceCode;
    let withoutComments = text;
    for (const { start, end } of context.sourceCode.getAllComments()) {
      const blank = text.slice(start, end).replaceAll(/[^\n]/g, ' ');
      withoutComments = withoutComments.slice(0, start) + blank + withoutComments.slice(end);
    }
    let depth = 0;

    function enter(node) {
      const name = functionName(node);
      const mayBeLong = depth === 0 && (isComponentName(name) || isHookName(name));
      depth += 1;
      if (mayBeLong) return;
      const lines = withoutComments
        .slice(node.start, node.end)
        .split('\n')
        .filter((line) => line.trim()).length;
      if (lines <= max) return;
      const subject = name ? `Function '${name}'` : 'This function';
      context.report({
        node: node.id ?? node,
        message: `${subject} has ${lines} lines. Maximum allowed is ${max}: only a component or a hook may be longer.`,
      });
    }

    function exit() {
      depth -= 1;
    }

    return {
      FunctionDeclaration: enter,
      FunctionExpression: enter,
      ArrowFunctionExpression: enter,
      'FunctionDeclaration:exit': exit,
      'FunctionExpression:exit': exit,
      'ArrowFunctionExpression:exit': exit,
    };
  },
};

// The components declared at the top level of a file, exported or not: a function, or `memo(…)`
// of one, with a component's name. One exported apart from its declaration, `export { Small }`,
// is exported under the name it is given there.
function topLevelComponents(program) {
  const components = [];
  for (const statement of program.body) {
    const exported = statement.type === 'ExportNamedDeclaration' || statement.type === 'ExportDefaultDeclaration';
    const declaration = exported ? statement.declaration : statement;
    if (!declaration) continue;
    if (declaration.type === 'FunctionDeclaration' && isComponentName(declaration.id?.name)) {
      components.push({ node: declaration, name: declaration.id.name, exported });
    }
    if (declaration.type !== 'VariableDeclaration') continue;
    for (const declarator of declaration.declarations) {
      const init = declarator.init;
      const isFunction =
        init?.type === 'ArrowFunctionExpression' || init?.type === 'FunctionExpression' || isComponentWrapper(init);
      if (isFunction && declarator.id.type === 'Identifier' && isComponentName(declarator.id.name)) {
        components.push({ node: declarator, name: declarator.id.name, exported });
      }
    }
  }
  for (const statement of program.body) {
    if (statement.type !== 'ExportNamedDeclaration' || statement.declaration) continue;
    for (const specifier of statement.specifiers) {
      const component = components.find((item) => item.name === specifier.local.name && !item.exported);
      if (component) Object.assign(component, { name: specifier.exported.name, exported: true });
    }
  }
  return components;
}

const componentFile = {
  meta: {
    type: 'suggestion',
    schema: [
      {
        type: 'object',
        properties: { maxHelperLines: { type: 'integer', minimum: 0 } },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    // Components live in .tsx files; a .ts file is logic, whatever its names.
    if (!context.filename.endsWith('.tsx')) return {};
    const maxHelperLines = context.options[0]?.maxHelperLines ?? DEFAULT_MAX_HELPER_LINES;
    const fileName = context.filename
      .split(/[\\/]/)
      .at(-1)
      .replace(/\.tsx$/, '');
    return {
      Program(program) {
        const lineOf = (offset) => context.sourceCode.text.slice(0, offset).split('\n').length;
        for (const { node, name, exported } of topLevelComponents(program)) {
          const reportAt = node.id ?? node;
          if (exported && name !== fileName) {
            context.report({
              node: reportAt,
              message: `Move '${name}' to ${name}.tsx: a file exports one component, named like the file.`,
            });
            continue;
          }
          const lines = lineOf(node.end) - lineOf(node.start) + 1;
          if (!exported && lines > maxHelperLines) {
            context.report({
              node: reportAt,
              message: `Move '${name}' to a file of its own: it has ${lines} lines, and a component that shares a file has at most ${maxHelperLines}.`,
            });
          }
        }
      },
    };
  },
};

const plugin = {
  meta: { name: 'react-budgets' },
  rules: {
    'component-file': componentFile,
    'max-function-lines': maxFunctionLines,
    'max-props': maxProps,
    'max-use-state': maxUseState,
    'no-object-literal-props': noObjectLiteralProps,
  },
};

/** Oxlint loads a plugin through its default export. */
export default plugin;
