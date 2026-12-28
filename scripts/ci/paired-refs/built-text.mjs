// The built side of the text phases. A read tree is rebuilt through the
// grammar's factories, the dispatch the factory-storage validator uses
// (materialize, then buildFactoryNodeFromReference with the read's tree, as
// the validator passes it, so each child is rebuilt too), with the factories run
// in the measured engine's build scope (scopeBuilders), so arena storage
// builds records and object storage builds object nodes. A node that does not
// rebuild, or whose rebuild still holds a node it did not build (one the read
// made), is replaced by its children, each tried in turn, so the largest
// subtrees that rebuild wholly are kept, and every node they hold is a
// factory's. The kinds whose rebuild held a read's node are counted
// (shallow). Three readers are timed over the rebuilt trees: a placed
// built leaf reached through its parent's slot, a text slot's value (a
// token interior's capture, which the slot's reader returns as a string), and
// a lone built leaf, each placed leaf's text built again on its own through its
// kind's builder, except a text the builder refuses on its own, which only its
// parent's form takes (a raw string's content). A version whose tree lacks one
// of the exports the rebuild needs fails, naming it.
//
// The leaf split (`leafSplit`) times each kind of leaf on its own, in three
// steps: getting the leaves (acquire), their first `$text` (first text) and
// REREADS more (text again). The kinds: an unplaced literal (a leaf builder's
// result), a placed built leaf (a rebuilt tree's leaf slot), a parsed leaf (a
// read tree's leaf slot) and an edited leaf (the leaf slot of the record a
// same-value edit of that slot made, which places the read's leaf). A leaf slot
// is an accessor of a kind that returned a leaf, and only a leaf, over the
// trees `classify` was given; the split never calls one before its timed
// acquire, and finds a tree's leaf slots through the records' other accessors.
// Parsed leaves are also each asked for a query facet (engine.query), which
// resolves the leaf by its coordinate, as a query's where step does for every
// item it visits. Each kind's loops are
// compiled on their own (`kindLoops`), so a loop's call sites see that kind's
// leaves alone; each kind's source ends in its name, as V8 compiles an
// identical `new Function` source once and its functions share one feedback
// vector.
import { performance } from 'node:perf_hooks';
import { REREADS, timedReads } from './corpus-batch.mjs';

async function exportOf(file, name) {
  const module = await import(file);
  if (module[name] === undefined) throw new Error(`built text: ${file} has no export ${name}`);
  return module[name];
}

const isLeaf = (value) => value !== null && typeof value === 'object' && typeof value.$text === 'function';
const isNode = (value) => value !== null && typeof value === 'object' && typeof value.$type === 'number';

const LOOPS = `return {
  acquire(pairs) { const leaves = new Array(pairs.length); for (let i = 0; i < pairs.length; i++) leaves[i] = pairs[i][0][pairs[i][1]](); return leaves; },
  build(builders, texts) { const leaves = new Array(texts.length); for (let i = 0; i < texts.length; i++) leaves[i] = builders[i](texts[i]); return leaves; },
  first(leaves) { let length = 0; for (let i = 0; i < leaves.length; i++) length += leaves[i].$text().length; return length; },
  again(leaves, passes) { let length = 0; for (let pass = 0; pass < passes; pass++) for (let i = 0; i < leaves.length; i++) length += leaves[i].$text().length; return length; },
  query(engine, leaves) { let facets = 0; for (let i = 0; i < leaves.length; i++) if (engine.query(leaves[i]) !== undefined) facets++; return facets; }
};`;
export const kindLoops = (kind) => new Function(`${LOOPS}\n// ${kind}`)();

const builderName = (kind) => kind.replace(/^_/, '').replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase());

const stringRead = (node, accessor) => {
  try {
    return typeof node[accessor] === 'function' && typeof node[accessor]() === 'string';
  } catch {
    return false;
  }
};

/** What the built text phases need of the tree at `root`, for `engine` reading `grammar` in `nodeStorage`. */
export async function builtText(root, grammar, engine, nodeStorage) {
  const tools = root + '/packages/tools/dist/';
  const common = root + '/packages/common/dist/';
  const loadNodeModel = await exportOf(tools + 'validate/common.js', 'loadNodeModel');
  const buildFactoryNodeFromReference = await exportOf(tools + 'validate/common.js', 'buildFactoryNodeFromReference');
  const materialize = await exportOf(tools + 'validate/common.js', nodeStorage === 'arena' ? 'materializeHoldingTree' : 'materialize');
  const accessorOf = await (await exportOf(tools + 'validate/common.js', 'loadSlotAccessorOf'))(grammar);
  const kindNameFromId = await (await exportOf(tools + 'validate/common.js', 'loadKindNameFromId'))(grammar);
  const scopeBuilders = await exportOf(common + 'engine-boundary.js', 'scopeBuilders');
  const storedSlotValues = await exportOf(common + 'utils.js', 'storedSlotValues');
  const sourceOf = await exportOf(common + 'utils.js', 'sourceOf');
  const treeOf = await exportOf(common + 'tree-token.js', 'treeOf');
  const { Factory } = await exportOf(common + 'source.js', 'Source');
  const { loadBuilders } = await import(tools + 'validate/common.js');
  const factoryMap = loadBuilders === undefined ? await exportOf(root + '/packages/' + grammar + '/dist/factories/raw.js', '_factoryMap') : await loadBuilders(grammar);
  const { factoryShapes, fieldAliasMap, factoryFields, factorySlots, polymorphVariants } = await loadNodeModel(grammar);
  const artifacts = { factoryMap: scopeBuilders(engine, factoryMap), factoryShapes, fieldAliasMap, factoryFields, factorySlots, polymorphVariants };
  const nodesUnder = (value) => storedSlotValues(value).flatMap(([, held]) => (Array.isArray(held) ? held : [held])).filter((held) => held !== null && typeof held === 'object' && typeof held.$type === 'number');
  const accessorsOf = (node) => Object.values(accessorOf(node.$type).accessors ?? {});

  /** `node` rebuilt, else each of its children in turn: each rebuilt tree beside the read node it was built from. */
  const shallow = new Map();
  const discarded = [];
  const release = (nodes) => {
    for (const node of [...nodes, ...discarded.splice(0)]) node[Symbol.dispose]?.();
  };
  const wholly = (built) => walk([built], false).every((node) => sourceOf(node) === Factory);
  function rebuilt(node, into) {
    let built = null;
    try {
      built = buildFactoryNodeFromReference(materialize(node, accessorOf), kindNameFromId(node.$type), artifacts, { kindNameFromId, accessorOf, tree: treeOf(node), placeText: true });
    } catch {
      built = null;
    }
    if (built !== null && built !== undefined && !wholly(built)) {
      const kind = kindNameFromId(node.$type);
      shallow.set(kind, (shallow.get(kind) ?? 0) + 1);
      discarded.push(built);
      built = null;
    }
    if (built !== null && built !== undefined) into.push({ from: node, built });
    else for (const child of nodesUnder(node)) rebuilt(child, into);
    return into;
  }

  const walk = (roots, factory) => {
    const nodes = [];
    const pending = [...roots];
    while (pending.length > 0) {
      const node = pending.pop();
      if (factory && sourceOf(node) !== Factory) throw new Error(`built text: a ${kindNameFromId(node.$type)} node of a rebuilt tree is not a factory's`);
      nodes.push(node);
      pending.push(...nodesUnder(node));
    }
    return nodes;
  };
  const leavesOf = (nodes) => nodes.filter((node) => typeof node.$text === 'function');

  let textSlots;
  /** The rebuilt trees of `roots` and their readers: placed leaves, text slots (node and accessor) and lone leaves. */
  function readers(roots) {
    const pairs = roots.flatMap((node) => rebuilt(node, []));
    const built = pairs.map(({ built }) => built);
    const nodes = walk(built, true);
    const placed = leavesOf(nodes);
    textSlots ??= new Set(nodes.flatMap((node) => accessorsOf(node).filter((accessor) => stringRead(node, accessor)).map((accessor) => `${node.$type} ${accessor}`)));
    const slots = nodes.flatMap((node) => accessorsOf(node).filter((accessor) => textSlots.has(`${node.$type} ${accessor}`)).map((accessor) => [node, accessor]));
    const lone = placed.flatMap((leaf) => {
      const builder = engine.build[builderName(kindNameFromId(leaf.$type))];
      if (typeof builder !== 'function') return [];
      try {
        return [builder(leaf.$text())];
      } catch {
        return [];
      }
    });
    return { pairs, built, placed, slots, lone };
  }

  /** The three readers over `roots`' rebuilt trees, timed by `timedReads`. */
  function phase(roots) {
    const { built, placed, slots, lone } = readers(roots);
    const timed = timedReads([...placed, ...lone], slots);
    release([...lone, ...built]);
    return { ...timed, counts: { trees: built.length, placed: placed.length, slots: slots.length, lone: lone.length } };
  }

  /** Each rebuilt tree's placed leaf texts against the leaf texts of the read node it was built from, as multisets by kind: the kinds that differ. A leaf the walk reaches as stored data (object storage's read children) holds its text as a string, not a reader. Not timed and not gating. */
  function check(roots) {
    const { pairs, built } = readers(roots);
    const tally = (nodes, into) => {
      for (const node of nodes) {
        if (node.$text === undefined) continue;
        const key = `${kindNameFromId(node.$type)}\0${typeof node.$text === 'function' ? node.$text() : node.$text}`;
        into.set(key, (into.get(key) ?? 0) + 1);
      }
      return into;
    };
    const read = new Map();
    const made = new Map();
    for (const { from, built: tree } of pairs) {
      tally(walk([from], false), read);
      tally(walk([tree], false), made);
    }
    release(built);
    const kinds = new Set();
    for (const key of new Set([...read.keys(), ...made.keys()])) if ((read.get(key) ?? 0) !== (made.get(key) ?? 0)) kinds.add(key.split('\0')[0]);
    return [...kinds].sort();
  }

  /** Each record under `roots`, `roots` included, once: reached through every accessor whose key `skip` does not name. */
  function recordsUnder(roots, visit, skip) {
    const pending = [...roots];
    const visited = new Set();
    while (pending.length > 0) {
      const node = pending.pop();
      if (visited.has(node)) continue;
      visited.add(node);
      for (const accessor of accessorsOf(node)) {
        const key = `${node.$type} ${accessor}`;
        if (skip?.has(key)) {
          visit(node, accessor, undefined);
          continue;
        }
        let value;
        try {
          value = node[accessor]();
        } catch {
          continue;
        }
        visit(node, accessor, value);
        for (const child of Array.isArray(value) ? value : [value]) if (isNode(child) && !isLeaf(child)) pending.push(child);
      }
    }
  }

  /** The accessors of a kind that returned a leaf, and only a leaf, over `roots` and every record under them. */
  function leafSlotsOf(roots) {
    const seen = new Map();
    recordsUnder(roots, (node, accessor, value) => {
      if (value === undefined || value === null) return;
      const key = `${node.$type} ${accessor}`;
      const tally = seen.get(key) ?? { leaf: 0, other: 0 };
      seen.set(key, tally);
      if (isLeaf(value)) tally.leaf++;
      else tally.other++;
    });
    return new Set([...seen].filter(([, { leaf, other }]) => leaf > 0 && other === 0).map(([key]) => key));
  }

  /** Each leaf slot under `roots` as its record and accessor; no leaf slot is called. */
  function leafPairs(roots, slots) {
    const pairs = [];
    recordsUnder(roots, (node, accessor) => {
      if (slots.has(`${node.$type} ${accessor}`)) pairs.push([node, accessor]);
    }, slots);
    return pairs;
  }

  let parsedSlots;
  let builtSlots;
  /** The leaf slots the split reads, from trees no timed batch reads: `roots`, read whole, and their rebuilds; the count of each. */
  function classify(roots) {
    parsedSlots = leafSlotsOf(roots);
    const trees = roots.flatMap((node) => rebuilt(node, [])).map(({ built }) => built);
    builtSlots = leafSlotsOf(trees);
    release(trees);
    return { parsed: parsedSlots.size, built: builtSlots.size };
  }

  const loops = Object.fromEntries(['literal', 'placed', 'parsed', 'edited'].map((kind) => [kind, kindLoops(kind)]));
  /** One kind's steps: `acquire` gets the values of the slots (an absent optional slot's is nothing), then the leaves' first text and REREADS more, and with `coordinates` a query facet of each, each timed; the values, and the row with the leaf count and the text length read. */
  function steps(loop, acquire, coordinates = false) {
    let start = performance.now();
    const values = acquire();
    const acquireMs = performance.now() - start;
    const leaves = values.filter(isLeaf);
    if (values.some((value) => value !== undefined && value !== null && !isLeaf(value))) throw new Error('built text: a leaf slot gave a value that is not a leaf');
    start = performance.now();
    const length = loop.first(leaves);
    const firstMs = performance.now() - start;
    start = performance.now();
    const again = loop.again(leaves, REREADS);
    const againMs = performance.now() - start;
    if (again !== REREADS * length) throw new Error('built text: a leaf read again gave other text');
    if (!coordinates) return { values, leaves, row: { acquireMs, firstMs, againMs, count: leaves.length, length } };
    start = performance.now();
    const facets = loop.query(engine, leaves);
    const queryMs = performance.now() - start;
    if (facets !== leaves.length) throw new Error('built text: a leaf a read gave answered no query facet');
    return { values, leaves, row: { acquireMs, firstMs, againMs, queryMs, count: leaves.length, length } };
  }

  /** The leaf split over the read trees `roots`, whose leaf slots no read has called: their parsed leaves, the leaves a same-value edit of each slot places, then the placed leaves of their rebuilds and each one's text built again as a literal. */
  function leafSplit(roots) {
    if (parsedSlots === undefined) throw new Error('built text: the leaf split runs only after classify');
    const parsedPairs = leafPairs(roots, parsedSlots);
    const parsed = steps(loops.parsed, () => loops.parsed.acquire(parsedPairs), true);
    const edits = [];
    parsedPairs.forEach(([node, accessor], at) => {
      const setter = node.$with?.[accessor];
      const leaf = parsed.values[at];
      if (typeof setter !== 'function' || !isLeaf(leaf)) return;
      try {
        edits.push([setter.call(node.$with, leaf), accessor]);
      } catch {
        // a slot whose same-value edit is refused gives no edited leaf
      }
    });
    const edited = steps(loops.edited, () => loops.edited.acquire(edits));
    release(edits.map(([edit]) => edit));
    const trees = roots.flatMap((node) => rebuilt(node, [])).map(({ built }) => built);
    const placedPairs = leafPairs(trees, builtSlots);
    const placed = steps(loops.placed, () => loops.placed.acquire(placedPairs));
    const sources = placed.leaves.flatMap((leaf) => {
      const builder = engine.build[builderName(kindNameFromId(leaf.$type))];
      if (typeof builder !== 'function') return [];
      const text = leaf.$text();
      try {
        builder(text)[Symbol.dispose]?.();
        return [[builder, text]];
      } catch {
        return [];
      }
    });
    const builders = sources.map(([builder]) => builder);
    const texts = sources.map(([, text]) => text);
    const literal = steps(loops.literal, () => loops.literal.build(builders, texts));
    release([...literal.leaves, ...trees]);
    return { literal: literal.row, placed: placed.row, parsed: parsed.row, edited: edited.row };
  }

  return { phase, check, classify, leafSplit, shallow: () => Object.fromEntries([...shallow].sort()) };
}

// builtText, then its untimed check over every source and the non-ASCII
// sources read whole, as every worker that times the built side runs it
// before its first batch.
export async function checkedBuiltText(root, grammar, engine, nodeStorage, sources, nonAscii) {
  const built = await builtText(root, grammar, engine, nodeStorage);
  const checked = sources.map((source) => engine.parse(source, { depth: Infinity }));
  const checkedForeign = nonAscii.map((source) => engine.parse(source, { depth: Infinity }));
  const builtCheck = { ascii: built.check(checked), nonAscii: built.check(checkedForeign), shallow: built.shallow(), leafSlots: built.classify([...checked, ...checkedForeign]) };
  for (const node of [...checked, ...checkedForeign]) node[Symbol.dispose]?.();
  return { built, builtCheck };
}
