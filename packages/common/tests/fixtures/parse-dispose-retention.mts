// Run with `node --expose-gc --import tsx`: prints one JSON line giving, per
// storage, how much heap a synchronous loop of parse, read and release keeps
// between its tenth and its thirtieth round, in MB. The loop never yields, so
// it runs as one job, and a collection can only be forced under `--expose-gc`.
import rust from '../../../rust/src/index.ts';
import { functionItemOf, identifierOf } from './function-item.mts';

if (typeof globalThis.gc !== 'function') throw new Error('run with --expose-gc');
const collect = globalThis.gc;

const SOURCE = Array.from({ length: 2000 }, (_, n) => `fn f${n}() { let s = "${'x'.repeat(40)}"; }\n`).join('');
const heap = (): number => {
	for (let n = 0; n < 4; n += 1) collect();
	return process.memoryUsage().heapUsed / 2 ** 20;
};

const kept: Record<string, number> = {};
for (const nodeStorage of ['object', 'arena'] as const) {
	using engine = await rust.createEngine({ nodeStorage });
	let from = 0;
	for (let round = 1; round <= 30; round += 1) {
		const root = engine.parse(SOURCE);
		if (identifierOf(functionItemOf(root)).$text() !== 'f0') throw new Error('expected f0');
		engine.release(root);
		if (round === 10) from = heap();
	}
	kept[nodeStorage] = Math.round((heap() - from) * 10) / 10;
}
console.log(JSON.stringify(kept));
