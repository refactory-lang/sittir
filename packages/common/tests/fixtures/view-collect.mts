// Run with `node --expose-gc --import tsx`: prints one JSON line reporting,
// per storage, whether a view only a query reached is collected while its
// tree lives, whether every route afterwards returns a view `$equals` the one
// a query returns, and whether the views of a tree its caller drops without
// releasing it are collected; and, in arena storage, whether a released root a
// caller still holds keeps none of the children it read. A child process,
// because a collection can only be forced under `--expose-gc`.
import { createEngine } from '../../src/index.ts';
import rust from '../../../rust/src/index.ts';

if (typeof globalThis.gc !== 'function') throw new Error('run with --expose-gc');
const collect = globalThis.gc;

type Let = { readonly $type: number; $equals(other: unknown): boolean };
type Root = { $query(): { $descendants: Iterable<unknown> }; statements(): readonly unknown[] };
const SOURCE = 'fn a() {}\nfn b() { let x = 1; }\n';

const tick = (): Promise<unknown> => new Promise((resolve) => setTimeout(resolve, 25));
// `deref()` keeps its target alive until the current job ends, and a finalizer
// runs in a later task, so every `gc()` runs in a job of its own.
async function collected(ref: WeakRef<object>): Promise<boolean> {
	for (let round = 0; round < 20; round += 1) {
		await tick();
		collect();
		await tick();
		if (ref.deref() === undefined) return true;
	}
	return false;
}

async function releasedRootKeepsNone(root: Root, read: (root: Root) => object): Promise<boolean> {
	const child = new WeakRef(read(root));
	(root as unknown as Disposable)[Symbol.dispose]();
	const kept = await collected(child);
	return kept && typeof root.statements === 'function';
}

async function measure(nodeStorage: 'object' | 'arena') {
	const engine = await createEngine(rust, { nodeStorage });
	const isLet = (node: unknown): node is Let => engine.is.letDeclaration(node as never);
	const parse = (): Root => engine.parse(SOURCE, { depth: 1 }) as unknown as Root;
	const viaQuery = (root: Root): Let => {
		const found = Array.from(root.$query().$descendants).find(isLet);
		if (found === undefined) throw new Error('expected a let declaration');
		return found;
	};
	const viaAccessors = (root: Root): Let => {
		const second = root.statements()[1] as { body(): { statements(): readonly unknown[] } };
		const found = second.body().statements()[0];
		if (!isLet(found)) throw new Error('expected a let declaration');
		return found;
	};
	const live = parse();
	const queryViewCollected = await collected(new WeakRef(viaQuery(live)));
	const again = viaQuery(live);
	const equalAfter = viaAccessors(live).$equals(again) && viaQuery(live).$equals(again);
	const dropped = ((): WeakRef<object>[] => {
		const root = parse();
		return [new WeakRef(root as object), new WeakRef(viaQuery(root)), new WeakRef(viaAccessors(root))];
	})();
	let droppedTreeViewsCollected = true;
	for (const ref of dropped) droppedTreeViewsCollected = (await collected(ref)) && droppedTreeViewsCollected;
	const releasedRootKeepsNoChild = nodeStorage === 'arena' ? await releasedRootKeepsNone(parse(), viaAccessors) : undefined;
	engine.dispose();
	return { queryViewCollected, equalAfter, droppedTreeViewsCollected, releasedRootKeepsNoChild };
}

console.log(JSON.stringify({ object: await measure('object'), arena: await measure('arena') }));
