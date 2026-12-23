/*
 * Reads the props a component takes, for the props budget in react-budgets.mjs.
 * Oxlint gives a rule one file and no types, so a props type is followed by its
 * text: through aliases of the same file, through imports written with @/ or a
 * relative path (the other file is read and parsed), through parts joined with &
 * or written as alternatives with |, and through Omit, Pick, Readonly, Partial,
 * Required and ComponentProps. A browser element's own attributes count as
 * nothing: a kit control is measured by what it adds.
 * A type that cannot be followed is reported, never passed uncounted.
 * See docs/code-style.md, "React".
 */

import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { parseAst } from 'vite';

const SAME_MEMBERS = new Set(['Readonly', 'Partial', 'Required']);
const KEPT_OR_LEFT = new Set(['Omit', 'Pick']);
const PROPS_OF = new Set(['ComponentProps', 'ComponentPropsWithoutRef', 'ComponentPropsWithRef']);
const UTILITIES = new Set([...SAME_MEMBERS, ...KEPT_OR_LEFT, ...PROPS_OF]);

// A props type the reader cannot follow. The message names what stopped it.
class Unreadable extends Error {}

const unreadable = (name) => new Unreadable(`${name} is not a type the budget reads`);

const isFunction = (node) => node?.type === 'ArrowFunctionExpression' || node?.type === 'FunctionExpression';

/** What a file declares at its top level: type aliases, functions by name, and where each import comes from. */
export function declarationsOf(program) {
  const types = new Map();
  const functions = new Map();
  const imports = new Map();
  for (const statement of program.body) {
    const declaration = statement.type === 'ExportNamedDeclaration' ? (statement.declaration ?? statement) : statement;
    if (declaration.type === 'TSTypeAliasDeclaration') types.set(declaration.id.name, declaration.typeAnnotation);
    if (declaration.type === 'FunctionDeclaration' && declaration.id) functions.set(declaration.id.name, declaration);
    for (const declarator of declaration.type === 'VariableDeclaration' ? declaration.declarations : []) {
      if (isFunction(declarator.init) && declarator.id.type === 'Identifier')
        functions.set(declarator.id.name, declarator.init);
    }
    // `export * from` and `export * as name from` name nothing one by one.
    for (const specifier of declaration.source ? (declaration.specifiers ?? []) : []) {
      // `import { a as b } from` names b here; `export { a as b } from` names b for the files that import it.
      const local = specifier.type === 'ExportSpecifier' ? specifier.exported : specifier.local;
      const remote = specifier.type === 'ExportSpecifier' ? specifier.local : specifier.imported;
      if (remote) imports.set(local.name, { source: declaration.source.value, name: remote.name });
    }
  }
  return { types, functions, imports };
}

// Parsed files by path. The time of the last change is part of the entry, so an editor's lint server sees an edit.
const parsedFiles = new Map();

function scopeOfFile(file, root) {
  const changed = statSync(file).mtimeMs;
  const known = parsedFiles.get(file);
  if (known?.changed === changed) return known.scope;
  const program = parseAst(readFileSync(file, 'utf8'), { lang: file.endsWith('x') ? 'tsx' : 'ts', astType: 'ts' });
  const scope = { file, root, ...declarationsOf(program) };
  parsedFiles.set(file, { changed, scope });
  return scope;
}

// The scope of the file that `name` is imported from, with the name it has there.
function importedFrom(name, scope) {
  const origin = scope.imports.get(name);
  if (!origin) return undefined;
  const { source } = origin;
  const base = source.startsWith('@/') ? join(scope.root, 'src', source.slice(2)) : join(dirname(scope.file), source);
  const file = source.startsWith('@/') || source.startsWith('.') ? [`${base}.ts`, `${base}.tsx`].find(existsSync) : '';
  return file ? { name: origin.name, scope: scopeOfFile(file, scope.root) } : undefined;
}

// Follows `name` to the file that declares it in `kind` (types or functions), and hands both to `read`.
function follow(name, kind, { scope, seen }, read) {
  const key = `${scope.file}#${name}`;
  if (seen.has(key)) throw unreadable(name);
  const next = new Set(seen).add(key);
  if (scope[kind].has(name)) return read(scope[kind].get(name), { scope, seen: next });
  const origin = importedFrom(name, scope);
  if (!origin) throw unreadable(name);
  return follow(origin.name, kind, { scope: origin.scope, seen: next }, read);
}

const literalKeys = (node) =>
  node.type === 'TSUnionType' ? node.types.flatMap(literalKeys) : [node.type === 'TSLiteralType' && node.literal.value];

function genericMembers(name, parts, at) {
  const [first, second] = parts;
  if (SAME_MEMBERS.has(name)) return membersOf(first, at);
  if (KEPT_OR_LEFT.has(name)) {
    const keys = literalKeys(second);
    if (keys.includes(false)) throw unreadable(`${name}<…>`);
    return membersOf(first, at).filter((member) => (name === 'Pick') === keys.includes(member.name));
  }
  // A browser element: its attributes are not the component's own props.
  if (first.type === 'TSLiteralType') return [];
  if (first.type !== 'TSTypeQuery' || first.exprName.type !== 'Identifier') throw unreadable(`${name}<…>`);
  return follow(first.exprName.name, 'functions', at, (component, found) => parameterMembers(component, found) ?? []);
}

function membersOf(type, at) {
  if (type?.type === 'TSParenthesizedType') return membersOf(type.typeAnnotation, at);
  // Parts that add up, or alternatives of which one is given: either way a name of any part is
  // a prop, and a name written in two parts is one prop.
  if (type?.type === 'TSIntersectionType' || type?.type === 'TSUnionType') {
    const members = type.types.flatMap((part) => membersOf(part, at));
    return [...new Map(members.map((member) => [member.name, member])).values()];
  }
  if (type?.type === 'TSTypeLiteral') {
    if (type.members.some((member) => !member.key)) throw unreadable('An index signature');
    return type.members.map((member) => ({
      name: member.key.name ?? member.key.value,
      type: member.typeAnnotation?.typeAnnotation,
      scope: at.scope,
    }));
  }
  if (type?.type !== 'TSTypeReference') throw unreadable('This shape');
  const name = type.typeName.name ?? type.typeName.right?.name;
  if (type.typeArguments && UTILITIES.has(name)) return genericMembers(name, type.typeArguments.params, at);
  // An alias of the app that takes type arguments has the same members whatever they are.
  const declared = at.scope.types.has(name) || at.scope.imports.has(name);
  if (type.typeArguments && !declared) throw unreadable(`${name}<…>`);
  return follow(name, 'types', at, membersOf);
}

// The props type of a component typed on its variable, `const Panel: FC<PanelProps> = (props) => …`.
function componentTypeArgument(component) {
  const wrapped = /^(?:memo|forwardRef)$/.test(
    component.parent?.callee?.property?.name ?? component.parent?.callee?.name,
  );
  const declarator = wrapped ? component.parent.parent : component.parent;
  const type = declarator?.type === 'VariableDeclarator' ? declarator.id.typeAnnotation?.typeAnnotation : undefined;
  const name = type?.typeName?.name ?? type?.typeName?.right?.name;
  return type?.type === 'TSTypeReference' && /^(?:FC|FunctionComponent)$/.test(name)
    ? type.typeArguments?.params[0]
    : undefined;
}

// The members of a component's first parameter, or of the props type its variable gives it, or
// undefined when it carries no type and no names.
function parameterMembers(component, at) {
  const first = component.params[0];
  const parameter = first?.type === 'AssignmentPattern' ? first.left : first;
  const type = parameter?.typeAnnotation?.typeAnnotation ?? componentTypeArgument(component);
  if (type) return membersOf(type, at);
  return parameter?.type === 'ObjectPattern' ? parameter.properties.map(() => ({})) : undefined;
}

// A member typed as an object written in place is a group: its own members are the props.
const countOf = (members) =>
  members.reduce((sum, member) => {
    const group = member.type?.type === 'TSTypeLiteral';
    return sum + (group ? countOf(membersOf(member.type, { scope: member.scope, seen: new Set() })) : 1);
  }, 0);

/**
 * How many props `component` takes: `{ count }`, `{ unreadable: why }` for a type that
 * cannot be followed, or `{}` for a parameter with no type. `file` is the component's
 * file and `root` the folder that holds `src`.
 */
export function countProps(component, program, { file, root }) {
  try {
    const members = parameterMembers(component, { scope: { file, root, ...declarationsOf(program) }, seen: new Set() });
    return members ? { count: countOf(members) } : {};
  } catch (problem) {
    if (problem instanceof Unreadable) return { unreadable: problem.message };
    throw problem;
  }
}
