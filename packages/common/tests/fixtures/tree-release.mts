// Run with `node --expose-gc --import tsx`: prints one JSON line reporting
// which trees the rust addon still holds after collections, in object
// storage, whose parsed nodes name their tree. A child process,
// because a collection can only be forced under `--expose-gc`.
import { createEngine } from '../../src/index.ts';
import { getActiveBackend } from '../../../rust/src/backend.ts';
import rust from '../../../rust/src/index.ts';
import { functionItemOf, identifierOf } from './function-item.mts';

const status = getActiveBackend();
if (status.name !== 'native') throw new Error(`native backend unavailable: ${status.reason}`);
const { native } = status;
if (typeof globalThis.gc !== 'function') throw new Error('run with --expose-gc');
const collect = globalThis.gc;

// A finalizer callback runs in a later task, never inside `gc()`, so each
// round yields to the event loop before counting again.
async function settle(target: number): Promise<void> {
	for (let round = 0; round < 20 && native.liveTreeCount() > target; round += 1) {
		collect();
		await new Promise((resolve) => setTimeout(resolve, 25));
	}
}

const engine = await createEngine(rust, { nodeStorage: 'object' });
const base = native.liveTreeCount();
const report: Record<string, unknown> = {};

// A built node around a parsed leaf: nothing else of the leaf's tree stays reachable.
const held = (() => {
	const leaf = identifierOf(functionItemOf(engine.parse('fn g() {}\n')));
	return engine.build.binaryExpression({ left: leaf, operator: '+', right: engine.build.identifier('y') });
})();
report.before = String(engine.render(held));
await settle(base);
report.heldCount = native.liveTreeCount() - base;
report.after = String(engine.render(held));

// A spread copy of a parsed leaf holds the leaf's tree as the leaf did.
const copied = (() => {
	const copy = { ...identifierOf(functionItemOf(engine.parse('fn c() {}\n'))) };
	return engine.build.binaryExpression({ left: copy, operator: '+', right: engine.build.identifier('y') });
})();
await settle(base + 1);
report.copyCount = native.liveTreeCount() - base;
report.afterCopy = String(engine.render(copied));

// A render handle is lazy: it holds the tree of a node nothing else names
// until it is turned into text.
const handles: { pending?: { toString(): string } } = {};
(() => {
	handles.pending = engine.render(functionItemOf(engine.parse('fn p() { a + b; }\n')));
})();
await settle(base + 3);
report.pendingCount = native.liveTreeCount() - base;
report.pending = String(handles.pending);
delete handles.pending;

// Trees nothing names are released.
for (let i = 0; i < 50; i += 1) engine.parse(`fn dropped${i}() {}\n`);
await settle(base + 2);
report.droppedCount = native.liveTreeCount() - base;

// A tree outlives a disposed engine, and is released once its node is gone.
const holder: { orphan?: unknown } = {};
await (async () => {
	const short = await createEngine(rust, { nodeStorage: 'object' });
	holder.orphan = short.parse('fn orphan() {}\n').statements()[0];
	short.dispose();
})();
await settle(base + 3);
report.orphanCount = native.liveTreeCount() - base;
delete holder.orphan;
await settle(base + 2);
report.afterOrphanCount = native.liveTreeCount() - base;

// A copy of a parsed node and its original have their sides in one native tree until one of them is written to:
// from then on that one has a tree of its own, which goes with it. The parsed tree goes with the last of the two,
// since both read their nodes from it.
type Original = ReturnType<typeof functionItemOf>;
interface Pair {
	original?: Original;
	copy?: ReturnType<Original['$with']['name']>;
}
const others = native.liveTreeCount();
const copies = async (dropped: 'original' | 'copy'): Promise<readonly number[]> => {
	const pair: Pair = {};
	(() => {
		pair.original = functionItemOf(engine.parse('fn h(a: T) {}\n'));
		pair.copy = pair.original.$with.name(engine.build.identifier('i'));
	})();
	const counts = [native.liveTreeCount() - others];
	const count = async (target: number): Promise<void> => {
		await settle(others + target);
		counts.push(native.liveTreeCount() - others);
	};
	(() => {
		pair.copy!.body().$update((draft) => {
			draft.$trivia.with({ leading: [engine.build.blockComment(engine.build.blockCommentRegular(' c '))] });
		});
	})();
	counts.push(native.liveTreeCount() - others);
	delete pair[dropped];
	await count(dropped === 'copy' ? 1 : 2);
	const left = String(engine.render(pair.original ?? pair.copy!));
	report[`${dropped}Dropped`] = left;
	delete pair.original;
	delete pair.copy;
	await count(0);
	return counts;
};
report.copyDroppedCounts = await copies('copy');
report.originalDroppedCounts = await copies('original');

// Read last, so both built nodes are still in use through every count above.
report.kept = `${engine.render(held)}; ${engine.render(copied)}`;

console.log(JSON.stringify(report));
