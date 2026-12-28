// What the report of the public API must not have (#788, D3).

/** A member for the templates of the grid, which an app would see. */
const PROTECTED =
  /^\s+(?:abstract |static )*protected (?:readonly |abstract |static )*(?:get |set )?([\wɵ]+)/;
/** API Extractor's note above an entry without a comment. */
const UNDOCUMENTED = /^\s*\/\/.*\(undocumented\)/;
const COMMENT = /^\s*\/\//;
/** The name an entry declares, after its modifiers. */
const NAME =
  /^\s*(?:(?:export|declare|abstract|static|readonly|class|interface|type|const|function|enum|get|set) )*([\wɵ]+|"[^"]+")/;

/** Where a class of the report starts, with its name. */
const CLASS = /^export (?:abstract )?class (\w+)/m;
/** An input or an output that Angular's part of a class names, by its property. */
const BINDING = /^ +"(\w+)": (?:\{|"[^"]+";)/gm;

/** What Angular writes in every class: `ɵcmp`, `ɵfac`. */
const isOfAngular = (name) => name.startsWith('ɵ');

/** The classes of a report: the name and the text of each. An entry ends with a `}` in column 0. */
function classesOf(report) {
  return report.split('\n}').flatMap((entry) => {
    const start = CLASS.exec(entry);
    return start ? [{ name: start[1], text: entry.slice(start.index) }] : [];
  });
}

/**
 * The inputs and outputs that are `@internal` by mistake. Angular still binds them, but no longer
 * checks their types in the templates of an app, and says nothing.
 */
function hiddenBindings(report) {
  return classesOf(report).flatMap(({ name, text }) =>
    [...text.matchAll(BINDING)]
      .map(([, property]) => property)
      .filter((property) => property !== 'alias')
      .filter((property) => !new RegExp(`^ +(?:readonly )?${property}: `, 'm').test(text))
      .map((property) => `${name}.${property} is for templates, but not in the types`),
  );
}

/** The problems of a report, one line each: what is wrong, and what to write. */
export function reportProblems(report) {
  const problems = hiddenBindings(report);
  let isUndocumented = false;
  for (const line of report.split('\n')) {
    if (COMMENT.test(line)) {
      isUndocumented ||= UNDOCUMENTED.test(line);
      continue;
    }
    const hidden = PROTECTED.exec(line)?.[1];
    const name = NAME.exec(line)?.[1] ?? line.trim();
    if (hidden) {
      problems.push(`${hidden} is protected: write @internal in its comment`);
    } else if (isUndocumented && !isOfAngular(name)) {
      problems.push(`${name} has no comment: write one, or @internal if it is not for apps`);
    }
    isUndocumented = false;
  }
  return problems;
}
