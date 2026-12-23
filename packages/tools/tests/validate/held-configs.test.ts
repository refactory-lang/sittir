import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { REPO_ROOT } from '@sittir/codegen/grammars';
import { createEngine } from '@sittir/common';
import { describe, expect, it } from 'vitest';
import { loadCorpusEntries } from '../../src/validate/common.ts';

const GRAMMARS = ['python', 'rust', 'typescript', 'go', 'java', 'csharp', 'scm'] as const;

type Node = Record<string, unknown> & { readonly $type: number; readonly $with?: Record<string, unknown> };
type Root = Node & { readonly $query: () => { readonly $descendants: Iterable<Node> } };
type Builder = (...input: unknown[]) => unknown;
const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && typeof (value as Node).$type === 'number';
const slotsOf = (node: Node): readonly (readonly [key: string, value: unknown])[] =>
	Object.keys(node.$with ?? {}).flatMap((key) => {
		const value = typeof node[key] === 'function' ? (node[key] as () => unknown)() : undefined;
		return value === undefined ? [] : [[key, value] as const];
	});

interface Call {
	readonly what: string;
	readonly text: string;
	readonly build: () => unknown;
}

const HEAD = [
	"import type * as T from '@grammar';",
	"import lang from '@grammar/index';",
	"import { createEngine } from '@sittir/common';",
	'type Item<V> = V extends readonly unknown[] ? { [I in keyof V]: NonNullable<V[I]> } : NonNullable<V>;',
	'type Slot<N, K extends keyof N> = N[K] extends (...args: never[]) => infer R ? Item<NonNullable<R>> : never;',
	"const { build, kinds } = await createEngine(lang, { verifyStructure: 'runtime' });"
];

function refusals(grammar: string, calls: readonly Call[]): ReadonlySet<Call> {
	const dir = mkdtempSync(join(tmpdir(), 'sittir-held-configs-'));
	try {
		const at = (path: string): string[] => [join(REPO_ROOT, 'packages', path)];
		const compilerOptions = {
			strict: true,
			noEmit: true,
			allowImportingTsExtensions: true,
			target: 'esnext',
			module: 'esnext',
			moduleResolution: 'bundler',
			skipLibCheck: true,
			types: [],
			paths: { '@grammar': at(`${grammar}/src/types.ts`), '@grammar/index': at(`${grammar}/src/index.ts`), '@sittir/types': at('types/src/index.ts'), '@sittir/common': at('common/src/index.ts') }
		};
		writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions, files: ['calls.ts'] }));
		writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
		writeFileSync(join(dir, 'calls.ts'), `${[...HEAD, ...calls.map(({ text }) => text)].join('\n')}\n`);
		const tsc = join(dirname(createRequire(import.meta.url).resolve('typescript/package.json')), 'bin/tsc');
		const { stdout } = spawnSync(process.execPath, [tsc, '-p', dir, '--pretty', 'false'], { encoding: 'utf8', cwd: REPO_ROOT, maxBuffer: 1 << 28 });
		const lines = [...stdout.matchAll(/calls\.ts\((\d+),\d+\): error/g)].map(([, line]) => Number(line) - HEAD.length - 1);
		if (lines.some((line) => line < 0)) throw new Error(`the prelude does not compile: ${stdout.slice(0, 500)}`);
		return new Set(lines.map((line) => calls[line]!));
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

/** A key only a config of another kind declares: the compiler checks a config in a union against the keys of every member. */
const FOREIGN_KEY = /undeclared config key/;

describe.each(GRAMMARS)('a config given for a node (%s)', (grammar) => {
	it('type-checks with its tag and without it exactly where it builds', async () => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		using engine = await createEngine(lang, { nodeStorage: 'object', verifyStructure: 'runtime' });
		const names = new Map(Object.entries(engine.kinds as unknown as Record<string, number>).map(([name, kind]) => [kind, name]));
		const builders = engine.build as unknown as Record<string, Builder | undefined>;
		const callee = (name: string): string => name[0]!.toLowerCase() + name.slice(1);
		const typed = (name: string, key: string): string => `${key}: null as never as Slot<T.${name}.Bound, '${key}'>`;
		const cases = new Map<string, readonly [whole: Call, ...configs: Call[]]>();
		for (const entry of loadCorpusEntries(grammar)) {
			const root = engine.parse(entry.source) as unknown as Root;
			for (const holder of [root, ...root.$query().$descendants]) {
				const name = names.get(holder.$type);
				const build = name === undefined ? undefined : builders[callee(name)];
				if (name === undefined || typeof build !== 'function') continue;
				const slots = slotsOf(holder);
				for (const [key, value] of slots) {
					const alone = Array.isArray(value) && slots.length === 1;
					for (const item of alone ? value : [value]) {
						const kind = isNode(item) ? names.get(item.$type) : undefined;
						if (!isNode(item) || kind === undefined) continue;
						const given = slotsOf(item);
						const what = alone ? `${name}(${kind})` : `${name}({ ${key}: ${kind} })`;
						if (given.length === 0 || cases.has(what)) continue;
						const beside = slots.flatMap(([other]) => (other === key ? [] : [typed(name, other)]));
						const call = (label: string, text: string, input: unknown): Call => ({
							what: label,
							text: `build.${callee(name)}(${alone ? text : `{ ${[...beside, `${key}: ${text}`].join(', ')} }`});`,
							build: () => (alone ? build(input) : build({ ...Object.fromEntries(slots), [key]: input }))
						});
						const texts = given.map(([slot]) => typed(kind, slot));
						const config = Object.fromEntries(given);
						cases.set(what, [
							call(what, `null as never as T.${kind}.Bound`, item),
							call(`${what} without its tag`, `{ ${texts.join(', ')} }`, config),
							call(`${what} with its tag`, `{ ${[`$type: kinds.${kind}`, ...texts].join(', ')} }`, { $type: item.$type, ...config })
						]);
					}
				}
			}
		}
		const refused = refusals(grammar, [...cases.values()].flat());
		const failure = ({ build }: Call): string | undefined => {
			try {
				engine.render(build() as never);
				return undefined;
			} catch (error) {
				return (error as Error).message;
			}
		};
		const compared = [...cases.values()].filter(([whole]) => !refused.has(whole) && failure(whole) === undefined).flatMap(([, ...configs]) => configs);
		expect(compared.length).toBeGreaterThan(0);
		expect(
			compared.flatMap((config) => {
				const thrown = failure(config);
				if (refused.has(config) === (thrown !== undefined) || FOREIGN_KEY.test(thrown ?? '')) return [];
				return [`${config.what}: ${thrown === undefined ? 'is a type error and builds' : `type-checks and throws: ${thrown}`}`];
			})
		).toEqual([]);
	}, 240_000);
});
