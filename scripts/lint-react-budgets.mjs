/*
 * Oxlint plugin for the two React budgets that no built-in rule covers:
 * how many props a component takes, and how many useState calls a component
 * or hook holds. Both are warnings counted by scripts/lint-baseline.mjs.
 */

const DEFAULT_MAX_PROPS = 8;
const DEFAULT_MAX_USE_STATE = 6;

const isComponentName = (name) => /^[A-Z]/.test(name ?? '');
const isHookName = (name) => /^use[A-Z0-9]/.test(name ?? '');

function functionName(node) {
  if (node.id?.name) return node.id.name;
  const parent = node.parent;
  return parent?.type === 'VariableDeclarator' && parent.id.type === 'Identifier' ? parent.id.name : undefined;
}

const optionsSchema = [
  { type: 'object', properties: { max: { type: 'integer', minimum: 0 } }, additionalProperties: false },
];

const maxProps = {
  meta: { type: 'suggestion', schema: optionsSchema },
  create(context) {
    const max = context.options[0]?.max ?? DEFAULT_MAX_PROPS;
    const typeAliases = new Map();
    const components = [];

    // Counts the members of an inline props type, or of a type declared in the
    // same file. A type from elsewhere cannot be counted and is skipped.
    function memberCount(type, seen = new Set()) {
      if (!type) return undefined;
      if (type.type === 'TSTypeLiteral') return type.members.length;
      if (type.type === 'TSIntersectionType') {
        const counts = type.types.map((part) => memberCount(part, seen));
        return counts.includes(undefined) ? undefined : counts.reduce((sum, count) => sum + count, 0);
      }
      if (type.type === 'TSTypeReference' && type.typeName.type === 'Identifier' && !type.typeArguments) {
        const name = type.typeName.name;
        if (seen.has(name)) return undefined;
        return memberCount(typeAliases.get(name), new Set(seen).add(name));
      }
      return undefined;
    }

    function propCount(props) {
      if (props.type === 'ObjectPattern') return props.properties.length;
      return memberCount(props.typeAnnotation?.typeAnnotation);
    }

    function collect(node) {
      const name = functionName(node);
      if (isComponentName(name) && node.params.length > 0) components.push({ node, name });
    }

    return {
      TSTypeAliasDeclaration(node) {
        typeAliases.set(node.id.name, node.typeAnnotation);
      },
      FunctionDeclaration: collect,
      FunctionExpression: collect,
      ArrowFunctionExpression: collect,
      // Checked at the end, so a props type declared below its component is known.
      'Program:exit'() {
        for (const { node, name } of components) {
          const count = propCount(node.params[0]);
          if (count === undefined || count <= max) continue;
          context.report({
            node: node.id ?? node,
            message: `Component '${name}' takes ${count} props. Maximum allowed is ${max}.`,
          });
        }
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

const plugin = {
  meta: { name: 'react-budgets' },
  rules: { 'max-props': maxProps, 'max-use-state': maxUseState },
};

/** Oxlint loads a plugin through its default export. */
export default plugin;
