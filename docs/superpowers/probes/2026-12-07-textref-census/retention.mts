// Usage: node --expose-gc --import tsx retention.mts [<storage> <case> <script>]
// With no arguments, runs every case in its own process, three times each, and
// prints the bytes each keeps. A case parses a fresh typescript source of about
// 2 MiB, takes one identifier leaf of 20 characters, keeps what the case says,
// releases the tree and drops the source, then parses and releases one small
// source, and measures heapUsed plus arrayBuffers after a full collection,
// against the same before the parse. The whole cycle runs once before, with
// another source, so compiled code and the engine's pools are not counted:
// - nothing: keeps nothing;
// - first: keeps the leaf's first $text();
// - second: keeps the leaf's second $text();
// - node: keeps the leaf node itself.
// The script is ascii; latin1, a comment holding é on every line, which V8
// still holds as a one-byte string; or two-byte, a comment holding 日 on every
// line, so the source is a two-byte string.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const STORAGES = ['object', 'arena'] as const;
const CASES = ['nothing', 'first', 'second', 'node'] as const;
const SCRIPTS = ['ascii', 'latin1', 'two-byte'] as const;
const ROUNDS = 3;

type Leaf = { $text(): string };
type Root = { $query(): { $descendants: { ofType(kind: number): Iterable<Leaf> } }; [Symbol.dispose]?(): void };
type Engine = { readonly kinds: Record<string, number>; parse(source: string): Root };

const memory = (): number => {
	globalThis.gc!();
	globalThis.gc!();
	const usage = process.memoryUsage();
	return usage.heapUsed + usage.arrayBuffers;
};

const sourceOf = (script: string, salt: string): string => {
	const comment = { ascii: '', latin1: ' // é', 'two-byte': ' // 日' }[script];
	const line = (i: number) => `const leafNameOf${salt}${String(i).padStart(6, '0')} = ${i};${comment}\n`;
	return Array.from({ length: 50_000 }, (_, i) => line(i)).join('');
};

const cycle = (engine: Engine, kept: string, script: string): unknown => {
	const root = engine.parse(sourceOf(script, Math.random().toString(36).slice(2, 6)));
	let leaf: Leaf | undefined;
	for (const each of root.$query().$descendants.ofType(engine.kinds.Identifier!)) {
		leaf = each;
		break;
	}
	let keep: unknown;
	if (kept === 'first') keep = leaf!.$text();
	else if (kept === 'second') {
		leaf!.$text();
		keep = leaf!.$text();
	} else if (kept === 'node') keep = leaf;
	root[Symbol.dispose]?.();
	return keep;
};

const measure = async (storage: string, kept: string, script: string): Promise<number> => {
	const { createEngine } = await import('@semmetree/common');
	const grammar = (await import(fileURLToPath(new URL('../../../../packages/typescript/src/index.ts', import.meta.url)))).default;
	using made = await createEngine(grammar, { nodeStorage: storage as 'object' | 'arena' });
	const engine = made as unknown as Engine;
	cycle(engine, kept, script);
	engine.parse('let settle = 1;\n')[Symbol.dispose]?.();
	const before = memory();
	const keep = cycle(engine, kept, script);
	engine.parse('let settle = 1;\n')[Symbol.dispose]?.();
	const after = memory();
	if (typeof keep === 'string' && keep.length !== 20) throw new Error(`kept ${keep.length} characters`);
	return after - before;
};

const [storage, kept, script] = process.argv.slice(2);
if (storage !== undefined) {
	console.log(await measure(storage, kept!, script!));
} else {
	const self = fileURLToPath(import.meta.url);
	console.log('| storage | script | kept | retained bytes (3 processes) |');
	console.log('|---|---|---|---|');
	for (const each of STORAGES)
		for (const text of SCRIPTS)
			for (const kind of CASES) {
				const bytes = Array.from({ length: ROUNDS }, () => Number(execFileSync(process.execPath, ['--expose-gc', '--import', 'tsx', self, each, kind, text], { encoding: 'utf8' }).trim()));
				console.log(`| ${each} | ${text} | ${kind} | ${bytes.map((value) => value.toLocaleString('en-US')).join(', ')} |`);
			}
}
