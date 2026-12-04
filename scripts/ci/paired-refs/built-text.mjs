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
import { timedReads } from './corpus-batch.mjs';

async function exportOf(file, name) {
  const module = await import(file);
  if (module[name] === undefined) throw new Error(`built text: ${file} has no export ${name}`);
  return module[name];
}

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
  const factoryMap = await exportOf(root + '/packages/' + grammar + '/dist/factories/raw.js', '_factoryMap');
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

  return { phase, check, shallow: () => Object.fromEntries([...shallow].sort()) };
}

// builtText, then its untimed check over every source and the non-ASCII
// sources read whole, as every worker that times the built side runs it
// before its first batch.
export async function checkedBuiltText(root, grammar, engine, nodeStorage, sources, nonAscii) {
  const built = await builtText(root, grammar, engine, nodeStorage);
  const checked = sources.map((source) => engine.parse(source, { depth: Infinity }));
  const checkedForeign = nonAscii.map((source) => engine.parse(source, { depth: Infinity }));
  const builtCheck = { ascii: built.check(checked), nonAscii: built.check(checkedForeign), shallow: built.shallow() };
  for (const node of [...checked, ...checkedForeign]) node[Symbol.dispose]?.();
  return { built, builtCheck };
}
