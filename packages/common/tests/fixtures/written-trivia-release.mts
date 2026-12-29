// Run with `node --expose-gc --import tsx`: prints one JSON line reporting,
// for each storage and for a parsed and a built root, how the root renders
// once a comment written into it from another parse is all that names the
// other parse, and how many trees are then live: the parsed root's alone in
// object storage, none in arena storage, whose parses keep no tree. A child
// process, because a collection can only be forced under `--expose-gc`.
import { createEngine } from '../../src/index.ts';
import { getActiveBackend } from '../../../rust/src/backend.ts';
import rust, { type Engine } from '../../../rust/src/index.ts';
import { functionItemOf } from './function-item.mts';

const status = getActiveBackend();
if (status.name !== 'native') throw new Error(`native backend unavailable: ${status.reason}`);
const { native } = status;
if (typeof globalThis.gc !== 'function') throw new Error('run with --expose-gc');
const collect = globalThis.gc;

// Overwrites the stack below the caller. A collector that scans the stack
// (Bun's) reads every word of it, and a frame does not clear the words it
// does not use, so a reference a returned call left there keeps its object
// for as long as the frames above it stand over those words.
function scrub(depth: number): number {
	return depth === 0 ? 0 : 1 + scrub(depth - 1);
}

async function settle(): Promise<void> {
	for (let round = 0; round < 10; round += 1) {
		scrub(2000);
		collect();
		await new Promise((resolve) => setTimeout(resolve, 25));
	}
}

interface Target {
	readonly root: { $render(): unknown };
	readonly item: ReturnType<typeof functionItemOf>;
}

function commentOf(engine: Engine): object {
	const [comment] = functionItemOf(engine.parse('// c\nfn d() {}\n')).$trivia.leading();
	if (comment === undefined) throw new Error('expected a leading comment');
	return comment as object;
}

// A frame of its own: a collector that scans the stack (Bun's) would keep a comment left in the frame that waits.
function write(item: Target['item'], engine: Engine): void {
	item.$update((draft) => {
		draft.$trivia.with({ leading: [commentOf(engine) as never] });
	});
}

async function rendered(engine: Engine, make: (engine: Engine) => Target): Promise<object> {
	await settle();
	const base = native.liveTreeCount();
	const { root, item } = make(engine);
	write(item, engine);
	const before = root.$render();
	await settle();
	let after: unknown;
	try {
		after = root.$render();
	} catch (error) {
		after = `throws: ${(error as Error).message.slice(0, 60)}`;
	}
	return { before, after, live: native.liveTreeCount() - base };
}

function parsed(engine: Engine): Target {
	const root = engine.parse('fn r() {}\n');
	return { root, item: functionItemOf(root) };
}

function built({ build }: Engine): Target {
	const item = build.functionItem({ name: build.identifier('r'), parameters: build.parameters(), body: build.block({ statements: [] }) });
	return { root: build.sourceFile({ statements: [item] }), item: item as never };
}

const report: Record<string, object> = {};
for (const nodeStorage of ['arena', 'object'] as const) {
	const engine = await createEngine(rust, { nodeStorage });
	report[nodeStorage] = { parsed: await rendered(engine, parsed), built: await rendered(engine, built) };
}
console.log(JSON.stringify(report));
