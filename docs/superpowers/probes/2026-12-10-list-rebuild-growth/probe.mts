// Arena memory over repeated list rebuilds of a live tree, per grammar and
// shape: parsed trees whose root list is rebuilt with `$with`, the previous
// root released unless the shape says it is kept. Reads arenaMemory() only.
//
// Usage, from the repository root, with the rust and python packages built:
//   pnpm exec tsx docs/superpowers/probes/2026-12-10-list-rebuild-growth/probe.mts [<grammar>...] [<change>:<items>...]
// With grammars named (rust), only those run; with shapes named (edit:1000 nested:3000), only those.

import python from '../../../../packages/python/dist/index.js';
import rust from '../../../../packages/rust/dist/index.js';

const GRAMMARS = {
	rust: {
		language: rust,
		item: (i: number) => `fn f${i}() { ${i} }\n`,
		holder: (i: number, inner: number) => `fn f${i}() {${Array.from({ length: inner }, (_, at) => ` fn g${at}() {}`).join('')} }\n`,
		inner: (holder: any): any[] => [...holder.body().statements()],
		withInner: (holder: any, items: any[]): any => holder.$with.body(holder.body().$with.statements(...items))
	},
	python: {
		language: python,
		item: (i: number) => `def f${i}():\n    return ${i}\n`,
		holder: (i: number, inner: number) => `def f${i}():\n${Array.from({ length: inner }, (_, at) => `    def g${at}():\n        pass\n`).join('')}`,
		inner: (holder: any): any[] => [...holder.body().block()],
		withInner: (holder: any, items: any[]): any => holder.$with.body(holder.body().$with.block(...items))
	}
};

/** reorder: one item moves; edit: one item is rebuilt; nested: one item inside one item's body is rebuilt; keep: edit, releasing nothing. */
type Change = 'reorder' | 'edit' | 'nested' | 'keep';

/** The items each body holds in the nested shape. */
const INNER = 4;

interface Shape {
	readonly items: number;
	readonly roots: number;
	readonly change: Change;
	readonly steps: number;
	/** Rebuild every item once, in one rebuild, before the first step. */
	readonly rebuiltFirst?: boolean;
}

const SHAPES: readonly Shape[] = [
	{ items: 100, roots: 1, change: 'reorder', steps: 100_000 },
	{ items: 100, roots: 1, change: 'edit', steps: 100_000 },
	{ items: 100, roots: 100, change: 'edit', steps: 400_000 },
	{ items: 1000, roots: 1, change: 'edit', steps: 20_000 },
	{ items: 1000, roots: 1, change: 'edit', steps: 20_000, rebuiltFirst: true },
	{ items: 100, roots: 1, change: 'keep', steps: 20_000 },
	{ items: 300, roots: 1, change: 'edit', steps: 20_000 },
	{ items: 3000, roots: 1, change: 'edit', steps: 40_000 },
	{ items: 1000, roots: 1, change: 'nested', steps: 60_000 },
	{ items: 3000, roots: 1, change: 'nested', steps: 120_000 }
];

const ONLY = process.argv.slice(2);
const ONLY_GRAMMARS = ONLY.filter((arg) => arg in GRAMMARS);
const ONLY_SHAPES = ONLY.filter((arg) => !(arg in GRAMMARS));

const DENSE_COPIES = 50;
const SAMPLES = 10;

/** A fixed sequence, so every run changes the same items in the same order. */
function sequence(seed: number): (below: number) => number {
	let state = seed;
	return (below) => {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return (state >>> 8) % below;
	};
}

const mib = (bytes: number): string => (bytes / 2 ** 20).toFixed(2);

async function measure(grammar: keyof typeof GRAMMARS, shape: Shape): Promise<void> {
	const { language, item, holder, inner, withInner } = GRAMMARS[grammar];
	const source = Array.from({ length: shape.items }, (_, i) => (shape.change === 'nested' ? holder(i, INNER) : item(i))).join('');
	// The two grammars' node types differ; the probe uses the members they share.
	const create = async (): Promise<any> => language.createEngine({ nodeStorage: 'arena' });

	const rebuild = (root: any, at: number): any => {
		const items = [...root.statements()];
		items[at] = items[at].$with.name(items[at].name());
		return root.$with.statements(...items);
	};
	const rebuildInner = (root: any, at: number, within: number): any => {
		const items = [...root.statements()];
		const held = inner(items[at]);
		held[within] = held[within].$with.name(held[within].name());
		items[at] = withInner(items[at], held);
		return root.$with.statements(...items);
	};
	const move = (root: any, from: number, to: number): any => {
		const items = [...root.statements()];
		items.splice(to, 0, ...items.splice(from, 1));
		return root.$with.statements(...items);
	};

	// The bytes one live copy takes when its records are written once, side by
	// side: many copies in one engine, so chunk rounding is shared among them.
	const dense = await create();
	const parsedDense = dense.parse(source);
	parsedDense.statements();
	const denseStart = dense.diagnostics.arenaMemory().chunks;
	const held: unknown[] = [];
	for (let copy = 0; copy < DENSE_COPIES; copy++) {
		const items = [...parsedDense.statements()];
		const written = shape.change === 'reorder' ? items : shape.change === 'nested' ? items.map((node: any) => withInner(node, inner(node).map((within: any) => within.$with.name(within.name())))) : items.map((node: any) => node.$with.name(node.name()));
		held.push(parsedDense.$with.statements(...written));
	}
	const denseBytes = ((dense.diagnostics.arenaMemory().chunks - denseStart) / DENSE_COPIES) * shape.roots;
	dense.dispose();

	const engine = await create();
	const roots: any[] = Array.from({ length: shape.roots }, () => engine.parse(source));
	for (const root of roots) root.statements();
	const parsed = engine.diagnostics.arenaMemory();
	if (shape.rebuiltFirst) {
		for (let r = 0; r < roots.length; r++) {
			const before = roots[r];
			roots[r] = before.$with.statements(...before.statements().map((node: any) => node.$with.name(node.name())));
			engine.release(before);
		}
	}
	const next = sequence(1);
	const rows: string[] = [];
	let peak = 0;
	const started = performance.now();
	for (let step = 1; step <= shape.steps; step++) {
		const r = next(shape.roots);
		const before = roots[r];
		roots[r] = shape.change === 'reorder' ? move(before, next(shape.items), next(shape.items)) : shape.change === 'nested' ? rebuildInner(before, next(shape.items), next(INNER)) : rebuild(before, next(shape.items));
		if (shape.change !== 'keep') engine.release(before);
		const built = engine.diagnostics.arenaMemory().chunks - parsed.chunks;
		peak = Math.max(peak, built);
		if (step % (shape.steps / SAMPLES) === 0) {
			const { counts, live } = engine.diagnostics.arenaMemory();
			rows.push(`| ${step} | ${mib(built)} | ${(built / denseBytes).toFixed(1)} | ${mib(counts - parsed.counts)} | ${live} |`);
		}
	}
	const seconds = (performance.now() - started) / 1000;
	for (const root of roots) {
		if (root.statements().length !== shape.items) throw new Error(`${grammar}: a root holds ${root.statements().length} of ${shape.items} items`);
	}
	engine.dispose();

	console.log(`\n### ${grammar}: ${shape.change}, ${shape.items} items, ${shape.roots} live root(s), ${shape.steps} steps${shape.rebuiltFirst ? ', every item rebuilt before the first step' : ''}\n`);
	console.log(
		`Parsed trees before any rebuild: ${mib(parsed.chunks)} MiB of chunks. One dense live set: ${mib(denseBytes)} MiB. ` +
			`Peak built bytes: ${mib(peak)} MiB, ${(peak / denseBytes).toFixed(1)}× dense. ${((seconds / shape.steps) * 1e6).toFixed(0)} µs a step.\n`
	);
	console.log('| step | built chunks MiB | ÷ dense | built counts MiB | live entries |\n|---|---|---|---|---|');
	console.log(rows.join('\n'));
}

for (const grammar of Object.keys(GRAMMARS) as (keyof typeof GRAMMARS)[]) {
	if (ONLY_GRAMMARS.length !== 0 && !ONLY_GRAMMARS.includes(grammar)) continue;
	for (const shape of SHAPES) if (ONLY_SHAPES.length === 0 || ONLY_SHAPES.includes(`${shape.change}:${shape.items}`)) await measure(grammar, shape);
}
