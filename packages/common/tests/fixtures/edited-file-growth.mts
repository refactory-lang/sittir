// Run with `node --expose-gc --import tsx`: prints one JSON line reporting, for
// each storage and program, the bytes held in JavaScript and natively after a
// file of 500 and one of 2,000 functions was edited, while the results are
// kept. A child process, because a collection can only be forced under
// `--expose-gc`.
import { createEngine } from '../../src/index.ts';
import { getActiveBackend } from '../../../rust/src/backend.ts';
import rust from '../../../rust/src/index.ts';

const status = getActiveBackend();
if (status.name !== 'native') throw new Error(`native backend unavailable: ${status.reason}`);
const { native } = status;
if (typeof globalThis.gc !== 'function') throw new Error('run with --expose-gc');
const collect = globalThis.gc;

/* eslint-disable @typescript-eslint/no-explicit-any */
type Program = (engine: any, root: any) => unknown;

const PROGRAMS: Readonly<Record<string, Program>> = {
	'a comment on each function, which is then copied': (engine, root) =>
		Array.from({ length: root.statements().length }, (_, n) => {
			root.statements()[n].$update((draft: any) => draft.$trivia.with({ leading: [`/* ${n} */`] }));
			return root.statements()[n].$with.name(engine.build.identifier(`g${n}`));
		}),
	'a comment on each function, then one print': (engine, root) => {
		for (let n = root.statements().length - 1; n >= 0; n--) root.statements()[n].$update((draft: any) => draft.$trivia.with({ leading: [`/* ${n} */`] }));
		return String(engine.render(root)).length;
	}
};

const settled = async (): Promise<void> => {
	for (let round = 0; round < 4; round++) {
		collect();
		await new Promise((resolve) => setTimeout(resolve, 10));
	}
};

async function held(nodeStorage: 'object' | 'arena', program: Program, functions: number): Promise<number> {
	const engine: any = await createEngine(rust, { nodeStorage });
	const bytes = (): number => process.memoryUsage().heapUsed + native.treeMemory().counted + (engine.diagnostics.arenaMemory?.()?.chunks ?? 0);
	const source = Array.from({ length: functions }, (_, n) => `fn f${n}(a: u8) -> u8 { a + ${n} }\n`).join('');
	await settled();
	const before = bytes();
	const root = engine.parse(source);
	const kept = program(engine, root);
	await settled();
	const grown = bytes() - before;
	if (root === undefined || kept === undefined) throw new Error('nothing kept');
	engine.dispose();
	return grown;
}

const report: Record<string, Record<string, readonly number[]>> = {};
for (const nodeStorage of ['object', 'arena'] as const) {
	report[nodeStorage] = {};
	for (const [name, program] of Object.entries(PROGRAMS)) {
		await held(nodeStorage, program, 100);
		report[nodeStorage][name] = [await held(nodeStorage, program, 500), await held(nodeStorage, program, 2000)];
	}
}
console.log(JSON.stringify(report));
