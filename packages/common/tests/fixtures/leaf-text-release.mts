// Run with `node --expose-gc --import tsx`: prints one JSON line giving, per
// storage, how much memory (heap and array buffers) six held leaves keep once
// their roots' release is seen, in MB. Each leaf names a function after a
// comment of at least 12 MB, in its own source string: three ASCII sources and
// three with multibyte text, each leaf read once, twice or three times before
// its root's release. A collection can only be forced under `--expose-gc`.
import rust from '../../../rust/src/index.ts';
import { TSKindId } from '../../../rust/src/kinds.ts';

if (typeof globalThis.gc !== 'function') throw new Error('run with --expose-gc');
const collect = globalThis.gc;

const NAME = 'a_rather_long_identifier_name';
const ascii = (n: number): string => `// ${String(n).repeat(16 * 2 ** 20)}\nfn ${NAME}() {}\n`;
const multibyte = (n: number): string => `// ${String(n).repeat(8 * 2 ** 20)}${'é'.repeat(4 * 2 ** 20)}\nfn ${NAME}() {}\n`;
const used = async (): Promise<number> => {
	for (let n = 0; n < 4; n += 1) {
		collect();
		await new Promise((resolve) => setTimeout(resolve, 20));
	}
	const { heapUsed, arrayBuffers } = process.memoryUsage();
	return (heapUsed + arrayBuffers) / 2 ** 20;
};

const kept: Record<string, number> = {};
for (const nodeStorage of ['object', 'arena'] as const) {
	using engine = await rust.createEngine({ nodeStorage });
	const read = (source: string, name: string, reads: number): object => {
		const root = engine.parse(source);
		const [statement] = root.statements();
		if (typeof statement !== 'object' || statement.$type !== TSKindId.FunctionItem) throw new Error('the source reads as a function item');
		const leaf = statement.name();
		if (leaf.$type !== TSKindId.Identifier) throw new Error('the function is named by an identifier');
		for (let n = 0; n < reads; n += 1) if (leaf.$text() !== name) throw new Error(`expected ${name}`);
		engine.release(root);
		return leaf;
	};
	read('fn b() {}\n', 'b', 2);
	const before = await used();
	const leaves: object[] = [];
	for (const source of [ascii, multibyte]) for (const reads of [1, 2, 3]) leaves.push(read(source(leaves.length + 1), NAME, reads));
	read('fn b() {}\n', 'b', 1);
	kept[nodeStorage] = Math.round(((await used()) - before) * 10) / 10;
	if (leaves.length !== 6) throw new Error('the six leaves are held to the end');
}
console.log(JSON.stringify(kept));
