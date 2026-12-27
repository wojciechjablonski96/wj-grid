// Reads what the reference of wj-grid shows (#297, D4): the model that API Extractor writes, and
// the default values of the inputs, which are only in the source.
import ts from 'typescript';

/** Called by Angular or read by its compiler, not by an application. */
const FOR_ANGULAR = /^ng(On|After|Do|Template)[A-Z]/;
/** The numbers of issues and design decisions: for who works on the grid, not for who uses it. */
const INTERNAL_NOTE = /\s?\((?:#\d+|D\d+)(?:,\s(?:#\d+|D\d+))*\)/g;

const textOf = (tokens) => tokens.map(({ text }) => text).join('');

/** Types name what they import by its place too: `import("@angular/core").Signal`, `i0.Signal`. */
const withoutPlaces = (type) => type.replaceAll(/\bimport\("[^"]+"\)\.|\bi\d+\./g, '');

const singleLine = (text) => text.replaceAll(/\s+/g, ' ').trim();

/** The text of a comment, without its frame and its internal notes. */
export function commentText(docComment = '') {
  return docComment
    .replace(/^\/\*\*/, '')
    .replace(/\*\/\s*$/, '')
    .split('\n')
    .map((line) => line.replace(/^\s*\* ?/, '').trimEnd())
    .join('\n')
    .replaceAll(INTERNAL_NOTE, '')
    .trim();
}

/** What Angular knows of a component or directive: its selector, inputs and outputs, by property. */
function declarationOf(item) {
  const member = item.members?.find(({ name }) => name === 'ɵcmp' || name === 'ɵdir');
  if (!member) {
    return undefined;
  }
  const text = textOf(member.excerptTokens);
  const inputs = [...text.matchAll(/"(\w+)": \{\s*"alias": "(\w+)";\s*"required": (true|false)/g)];
  const outputs = [...text.matchAll(/"(\w+)": "(\w+)";/g)].filter(([, name]) => name !== 'alias');
  return {
    selector: /, "([^"]+)",/.exec(text)[1],
    inputs: new Map(
      inputs.map(([, property, name, required]) => [
        property,
        { name, isRequired: required === 'true' },
      ]),
    ),
    outputs: new Map(outputs.map(([, property, name]) => [property, name])),
  };
}

/** `InputSignal<string>` as `string`; a transform also names what it accepts, which is left out. */
export function valueType(signalType) {
  const inner = /^\w+<([\s\S]*)>$/.exec(signalType)?.[1];
  if (inner === undefined) {
    return signalType;
  }
  let depth = 0;
  for (const [index, character] of [...inner].entries()) {
    const isArrow = character === '>' && inner[index - 1] === '=';
    if ('<([{'.includes(character)) depth++;
    if (!isArrow && '>)]}'.includes(character)) depth--;
    if (character === ',' && depth === 0) return inner.slice(0, index);
  }
  return inner;
}

function typeOf(member) {
  const range = member.propertyTypeTokenRange;
  return range
    ? singleLine(textOf(member.excerptTokens.slice(range.startIndex, range.endIndex)))
    : singleLine(textOf(member.excerptTokens)).replace(/;$/, '');
}

const isPublished = ({ kind, name, isProtected }) =>
  kind !== 'Constructor' && !isProtected && !name.startsWith('ɵ') && !FOR_ANGULAR.test(name);

/** The part of the page that a member of a component is in. */
function roleOf(member, declaration) {
  if (declaration?.inputs.has(member.name)) return 'input';
  if (declaration?.outputs.has(member.name)) return 'output';
  return member.kind.startsWith('Method') ? 'method' : 'property';
}

function readMember(member, declaration, defaults) {
  const role = roleOf(member, declaration);
  const input = declaration?.inputs.get(member.name);
  const type = withoutPlaces(typeOf(member));
  return {
    name: input?.name ?? declaration?.outputs.get(member.name) ?? member.name,
    role,
    type: role === 'input' || role === 'output' ? valueType(type) : type,
    isOptional: Boolean(member.isOptional),
    isRequired: Boolean(input?.isRequired),
    isTwoWay: role === 'input' && Boolean(declaration.outputs.has(member.name)),
    defaultValue: defaults?.get(member.name),
    comment: commentText(member.docComment),
  };
}

const GROUPS = {
  Class: 'services',
  Function: 'functions',
  Interface: 'types',
  TypeAlias: 'types',
  Variable: 'constants',
};

/** The members of an interface after those of the ones it extends, which are exports too. */
function membersOf(item, items) {
  const inherited = (item.extendsTokenRanges ?? [])
    .map(({ startIndex }) => items.find(({ name }) => name === item.excerptTokens[startIndex].text))
    .flatMap((base) => (base ? membersOf(base, items) : []));
  const own = item.members ?? [];
  const isReplaced = ({ name }) => own.some((member) => member.name === name);
  return [...inherited.filter((member) => !isReplaced(member)), ...own];
}

/** The exports of the package, each with its published members. */
export function readModel(model, defaultsByClass) {
  const items = model.members[0].members;
  return items.map((item) => {
    const declaration = declarationOf(item);
    return {
      name: item.name,
      group: declaration ? 'components' : GROUPS[item.kind],
      selector: declaration?.selector,
      signature: withoutPlaces(textOf(item.excerptTokens))
        .replace(/^export declare /, '')
        .trim(),
      comment: commentText(item.docComment),
      members: membersOf(item, items)
        .filter(isPublished)
        .map((member) => readMember(member, declaration, defaultsByClass.get(item.name))),
    };
  });
}

const isExported = (statement) => /^export /.test(statement.getText());

/** The values of the constants of a file, by name, as they are written. */
function constantsOf(file, isWanted = () => true) {
  return file.statements
    .filter(ts.isVariableStatement)
    .filter(isWanted)
    .flatMap(({ declarationList }) => [...declarationList.declarations])
    .filter(({ initializer }) => initializer)
    .map(({ name, initializer }) => [name.getText(), singleLine(initializer.getText())]);
}

/** The inputs of a class with the first argument of `input(…)` or `model(…)`. */
function defaultsOf(declaration) {
  return declaration.members
    .filter(ts.isPropertyDeclaration)
    .filter(({ initializer }) => initializer && ts.isCallExpression(initializer))
    .filter(({ initializer }) => /^(input|model)$/.test(initializer.expression.getText()))
    .map(({ name, initializer }) => [
      name.getText(),
      singleLine(initializer.arguments[0]?.getText() ?? 'undefined'),
    ]);
}

/** The value of a constant of `file`, or of the one exported with that name; else `text` itself. */
function constantValue(text, file, files) {
  const own = new Map(constantsOf(file)).get(text);
  const all = new Set(
    files
      .flatMap((other) => constantsOf(other, isExported))
      .filter(([name]) => name === text)
      .map(([, value]) => value),
  );
  if (own === undefined && all.size > 1) {
    throw new Error(`${text} is exported with different values`);
  }
  return own ?? [...all][0] ?? text;
}

/** The defaults of the inputs, by class and property; a constant stands as its value. */
export function readDefaults(sources) {
  const files = sources.map((source) =>
    ts.createSourceFile('source.ts', source, ts.ScriptTarget.Latest, true),
  );
  const valuesOf = (declaration, file) =>
    defaultsOf(declaration).map(([name, text]) => [name, constantValue(text, file, files)]);
  return new Map(
    files.flatMap((file) =>
      file.statements
        .filter(ts.isClassDeclaration)
        .map((declaration) => [declaration.name?.text, new Map(valuesOf(declaration, file))]),
    ),
  );
}
