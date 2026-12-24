// Run with `node --expose-gc --import tsx`, naming a case: prints how much
// memory (heap and array buffers), in MB, the one text the case keeps holds
// once every node of its read is released, its source a fresh string of at
// least 8 MB. `first-ascii` and `first-two-byte` keep a parsed leaf's first
// `$text()`, of 29 characters, from an ASCII source and from one V8 holds as
// two-byte; `first-short` keeps one of 3 characters, `first-two-letters` one of 2
// that are not both ASCII, `first-long` and `first-long-ascii` one of 5,000 from
// either source; `placed-after-release` keeps the first `$text()` of that leaf
// placed under a built holder, read after its root's release, from a
// two-byte source. A collection can only be forced under `--expose-gc`.
import { nodeText } from '../../src/utils.ts';
import rust from '../../../rust/src/index.ts';
import { functionItemOf, identifierOf } from './function-item.mts';

if (typeof globalThis.gc !== 'function') throw new Error('run with --expose-gc');
const collect = globalThis.gc;

const CASES = ['first-ascii', 'first-two-byte', 'first-short', 'first-two-letters', 'first-long', 'first-long-ascii', 'placed-after-release'] as const;
const kase = process.argv[2] as (typeof CASES)[number];
if (!CASES.includes(kase)) throw new Error(`name a case: ${CASES.join(', ')}`);
const LONG = 'a'.repeat(5000);
const NAMES: Partial<Record<(typeof CASES)[number], string>> = { 'first-short': 'log', 'first-two-letters': 'né', 'first-long': LONG, 'first-long-ascii': LONG };
const NAME = NAMES[kase] ?? 'a_rather_long_identifier_name';

const source = (salt: string): string => (kase.endsWith('ascii') ? `// ${salt}${'1'.repeat(8 * 2 ** 20)}\nfn ${NAME}() {}\n` : `// ${salt}${'日'.repeat(4 * 2 ** 20)}\nfn ${NAME}() {}\n`);
const used = async (): Promise<number> => {
	for (let n = 0; n < 4; n += 1) {
		collect();
		await new Promise((resolve) => setTimeout(resolve, 20));
	}
	const { heapUsed, arrayBuffers } = process.memoryUsage();
	return (heapUsed + arrayBuffers) / 2 ** 20;
};

using engine = await rust.createEngine({ nodeStorage: 'arena' });
const keep = (text: string): string | undefined => {
	const root = engine.parse(text);
	const leaf = identifierOf(functionItemOf(root));
	if (kase !== 'placed-after-release') {
		const first = leaf.$text();
		engine.release(root);
		return first;
	}
	const built = engine.build.functionItem({ name: leaf, parameters: engine.build.parameters(), body: engine.build.block() });
	engine.release(root);
	const first = nodeText(built.name());
	engine.release(built);
	return first;
};
const settle = (): void => engine.release(engine.parse('fn b() {}\n'));

keep(source('warm'));
settle();
const before = await used();
const kept = keep(source(Math.random().toString(36).slice(2, 8)));
settle();
const after = await used();
if (kept !== NAME) throw new Error(`kept ${kept}`);
console.log(JSON.stringify(Math.round((after - before) * 10) / 10));
