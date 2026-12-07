// Run with `node --expose-gc --import tsx`: prints one JSON line reporting,
// for each storage, how a parsed root renders once a comment written into it
// from another parse is all that names the other parse, and how many trees
// are then live: both parses' in object storage, none in arena storage, whose
// parses keep no tree. A child process, because a
// collection can only be forced under `--expose-gc`.
import { createEngine } from '../../src/index.ts';
import { getActiveBackend } from '../../../rust/src/backend.ts';
import rust from '../../../rust/src/index.ts';
import { functionItemOf } from './function-item.mts';

const status = getActiveBackend();
if (status.name !== 'native') throw new Error(`native backend unavailable: ${status.reason}`);
const { native } = status;
if (typeof globalThis.gc !== 'function') throw new Error('run with --expose-gc');
const collect = globalThis.gc;

async function settle(): Promise<void> {
	for (let round = 0; round < 10; round += 1) {
		collect();
		await new Promise((resolve) => setTimeout(resolve, 25));
	}
}

const report: Record<string, unknown> = {};
for (const nodeStorage of ['arena', 'object'] as const) {
	const engine = await createEngine(rust, { nodeStorage });
	const base = native.liveTreeCount();
	const recipient = engine.parse('fn r() {}\n');
	(() => {
		const [comment] = functionItemOf(engine.parse('// c\nfn d() {}\n')).$trivia.leading();
		if (comment === undefined) throw new Error('expected a leading comment');
		functionItemOf(recipient).$trivia.leading(comment);
	})();
	const before = recipient.$render();
	await settle();
	let after: string;
	try {
		after = recipient.$render();
	} catch (error) {
		after = `throws: ${(error as Error).message.slice(0, 60)}`;
	}
	report[nodeStorage] = { before, after, live: native.liveTreeCount() - base };
}
console.log(JSON.stringify(report));
