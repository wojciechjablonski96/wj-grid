// Writes the reference of wj-grid for its documentation (#297, D4): one page per export, from the
// comments in the code. Fails when something published has no comment or links to nothing.
import { mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { readDefaults, readModel } from './api-model.mjs';

const ROLES = [
  ['input', 'Inputs'],
  ['output', 'Outputs'],
  ['property', 'Properties'],
  ['method', 'Methods'],
];
const LINK = /\{@link\s([\w.]+)(?:\s?\|([^}]+))?\}/g;
const CODE = /(```[\s\S]*?```|`[^`]*`)/;

/** Text that Markdown and HTML leave as it is. */
const escaped = (text) => text.replaceAll(/[&<>*_`|[\]{}~\\]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * What the pages link to: exports by name, with their address and their members. The address is
 * relative, as every page is in the folder of a group: the site can be served under any path (#790).
 */
function indexOf(items) {
  return new Map(
    items.map(({ name, group, members }) => [
      name,
      {
        address: `../../${group}/${name.toLowerCase()}/`,
        members: new Set(members.map((member) => member.name)),
      },
    ]),
  );
}

/** A type, with the exports in it linked to their pages. */
function linkedType(type, index) {
  const parts = type.split(/\b(\w+)\b/).map((part) => {
    const target = index.get(part);
    return target ? `<a href="${target.address}">${part}</a>` : escaped(part);
  });
  return `<code>${parts.join('')}</code>`;
}

/** The address of `Name`, `Name.member` or a member of the page itself; undefined when none. */
function linkAddress(target, pageName, index) {
  const [name, member] = target.split('.');
  if (index.has(name)) {
    const { address, members } = index.get(name);
    if (!member) return address;
    return members.has(member) ? `${address}#${member.toLowerCase()}` : undefined;
  }
  return !member && index.get(pageName).members.has(name) ? `#${name.toLowerCase()}` : undefined;
}

/** A comment as Markdown: its links, its tags, and no HTML but in code. */
function markdownOf(comment, pageName, index, problems) {
  return comment
    .replaceAll(/^@param\s+(\w+)\s*-?\s*/gm, '- `$1`: ')
    .replaceAll(/^@returns\s*/gm, '\nReturns: ')
    .replaceAll(/^@example\s*/gm, '\nExample:\n\n')
    .split(CODE)
    .map((part, position) => {
      if (position % 2 === 1) return part;
      return part
        .replaceAll(LINK, (_, target, text) => {
          const address = linkAddress(target, pageName, index);
          if (!address) problems.push(`${pageName}: {@link ${target}} leads to nothing`);
          return `[${text?.trim() ?? target}](${address})`;
        })
        .replaceAll('{@link', (link) => {
          problems.push(`${pageName}: a ${link} is not a name`);
          return link;
        })
        .replaceAll('<', '&lt;');
    })
    .join('')
    .trim();
}

function memberFacts({ isRequired, isOptional, defaultValue }) {
  if (isRequired) return ' · required';
  if (defaultValue && defaultValue !== 'undefined') {
    return ` · default <code>${escaped(defaultValue)}</code>`;
  }
  return isOptional || defaultValue ? ' · optional' : '';
}

/** A member of a page. Its facts are HTML, which keeps the quotes of a type as they are. */
function memberSection(member, markdown, index) {
  const twoWay = member.isTwoWay ? ` · two-way, <code>[(${member.name})]</code>` : '';
  return [
    `### ${member.name}`,
    `<p>${linkedType(member.type, index)}${memberFacts(member)}${twoWay}</p>`,
    markdown(member.comment),
  ].join('\n\n');
}

/** How to use it: its import, and the selector of a component or the declaration of the rest. */
function usageOf({ name, group, selector, signature }) {
  const keyword = group === 'types' ? 'import type' : 'import';
  return [
    selector ? `Selector: \`${selector}\`` : `\`\`\`ts\n${signature}\n\`\`\``,
    `\`\`\`ts\n${keyword} { ${name} } from '@wojciechjablonski/grid-angular';\n\`\`\``,
  ];
}

function pageOf(item, index, problems) {
  const markdown = (comment) => markdownOf(comment, item.name, index, problems);
  const sections = ROLES.flatMap(([role, title]) => {
    const members = item.members.filter((member) => member.role === role);
    return members.length === 0
      ? []
      : [`## ${title}`, ...members.map((member) => memberSection(member, markdown, index))];
  });
  const page = [
    `---\ntitle: ${item.name}\neditUrl: false\n---`,
    markdown(item.comment),
    ...usageOf(item),
    ...sections,
  ];
  return `${page.join('\n\n')}\n`;
}

/** The pages by path, and what stops them from being published. */
export function referencePages(items) {
  const index = indexOf(items);
  const problems = items.flatMap((item) => [
    ...(item.comment ? [] : [`${item.name} has no comment`]),
    ...item.members
      .filter(({ comment }) => !comment)
      .map(({ name }) => `${item.name}.${name} has no comment`),
  ]);
  const pages = new Map(
    items.map((item) => [
      `${item.group}/${item.name.toLowerCase()}.md`,
      pageOf(item, index, problems),
    ]),
  );
  return { pages, problems };
}

function write(folder, pages) {
  rmSync(folder, { recursive: true, force: true });
  for (const [path, text] of pages) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), text);
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const projects = join(dirname(fileURLToPath(import.meta.url)), '..', 'projects');
  const source = join(projects, 'wj-grid', 'src');
  const sources = readdirSync(source, { recursive: true })
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.spec.ts'))
    .map((file) => readFileSync(join(source, file), 'utf8'));
  const model = JSON.parse(
    readFileSync(join(projects, 'wj-grid', 'temp', 'wj-grid.api.json'), 'utf8'),
  );
  const { pages, problems } = referencePages(readModel(model, readDefaults(sources)));
  write(join(projects, 'wj-grid-docs', 'src', 'content', 'docs', 'reference'), pages);
  console.log(problems.join('\n') || `The reference has ${pages.size} pages.`);
  process.exitCode = problems.length > 0 ? 1 : 0;
}
