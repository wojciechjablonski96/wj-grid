/**
 * Signals without a framework, with the behaviour the grid counts on: values made only when read,
 * kept while what they read is the same, compared with `equal`, and never a half-changed state.
 *
 * A write moves one clock on. A computed value that is read later than its last check asks what it
 * read, in order, whether that changed, and runs again only then. Nothing points from a value to
 * its readers, so a grid that goes away leaves nothing behind.
 */

type Equal<V> = (a: V, b: V) => boolean;

/** What a value read, and the version it had. */
interface Read {
  readonly node: Node;
  readonly version: number;
}

interface Node {
  version: number;
  /** Brings `version` up to date. */
  check(): void;
}

const NODE = Symbol('node');

export interface Signal<V> {
  (): V;
  readonly [NODE]: Node;
}

export interface WritableSignal<V> extends Signal<V> {
  set(value: V): void;
  update(change: (value: V) => V): void;
  asReadonly(): Signal<V>;
}

export interface Options<V> {
  readonly equal?: Equal<V>;
}

let clock = 0;
let reads: Read[] | null = null;
const watchers = new Set<() => void>();

/** Called after every write, whatever was written: the reader checks what it needs. */
export function onWrite(watcher: () => void): () => void {
  watchers.add(watcher);
  return () => watchers.delete(watcher);
}

function tellWatchers(): void {
  clock++;
  watchers.forEach((watcher) => watcher());
}

function read<V>(node: Node & { value: V }): V {
  node.check();
  reads?.push({ node, version: node.version });
  return node.value;
}

export function untracked<V>(run: () => V): V {
  const outer = reads;
  reads = null;
  try {
    return run();
  } finally {
    reads = outer;
  }
}

export function isSignal(value: unknown): value is Signal<unknown> {
  return typeof value === 'function' && NODE in value;
}

function signalOf<V>(node: Node & { value: V }): Signal<V> {
  return Object.assign(() => read(node), { [NODE]: node });
}

function writable<V>(node: Node & { value: V }, equal: Equal<V>): WritableSignal<V> {
  const set = (value: V): void => {
    node.check();
    if (!equal(node.value, value)) {
      node.value = value;
      node.version++;
      tellWatchers();
    }
  };
  const update = (change: (value: V) => V): void => {
    node.check();
    set(change(node.value));
  };
  return Object.assign(signalOf(node), { set, update, asReadonly: () => signalOf(node) });
}

export function signal<V>(value: V, { equal = Object.is }: Options<V> = {}): WritableSignal<V> {
  return writable({ value, version: 1, check: () => undefined }, equal);
}

class Computed<V> implements Node {
  value!: V;
  version = 0;
  private checkedAt = -1;
  private readonly sources: Read[] = [];
  private isRunning = false;

  constructor(
    private readonly compute: (previous: V | undefined, isFirst: boolean) => V,
    private readonly equal: Equal<V>,
  ) {}

  check(): void {
    if (this.checkedAt === clock) {
      return;
    }
    if (this.version === 0 || this.sources.some(hasChanged)) {
      this.run();
    }
    this.checkedAt = clock;
  }

  private run(): void {
    if (this.isRunning) {
      throw new Error('A computed value reads itself.');
    }
    const outer = reads;
    const found: Read[] = [];
    reads = found;
    this.isRunning = true;
    try {
      const isFirst = this.version === 0;
      const value = this.compute(this.value, isFirst);
      if (isFirst || !untracked(() => this.equal(this.value, value))) {
        this.value = value;
        this.version++;
      }
      this.sources.splice(0, Infinity, ...found);
    } finally {
      reads = outer;
      this.isRunning = false;
    }
  }
}

function hasChanged({ node, version }: Read): boolean {
  node.check();
  return node.version !== version;
}

export function computed<V>(compute: () => V, { equal = Object.is }: Options<V> = {}): Signal<V> {
  return signalOf(new Computed<V>(compute, equal));
}

interface Linked<S, V> extends Options<V> {
  readonly source: () => S;
  readonly computation: (source: S, previous?: { source: S; value: V }) => V;
}

/** A value that can be written, and that starts again when its source changes. */
export function linkedSignal<S, V>(link: Linked<S, V> | (() => V)): WritableSignal<V> {
  if (typeof link === 'function') {
    return linkedSignal<V, V>({ source: link, computation: (value) => value });
  }
  const { source, computation, equal = Object.is } = link;
  let last: S;
  const node = new Computed<V>((value, isFirst) => {
    const next = source();
    const made = computation(next, isFirst ? undefined : { source: last, value: value as V });
    last = next;
    return made;
  }, equal);
  return writable(node, equal);
}
