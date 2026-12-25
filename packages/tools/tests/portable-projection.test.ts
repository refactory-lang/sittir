import type { PortableBuildTable } from '@sittir/model/portable-table';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspect, isDeepStrictEqual } from 'node:util';
import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { classifierOf, hasKind } from '@sittir/common/portable';
import { portableOn } from '@sittir/common/testing';
import { accessedValues, storedValues } from '@sittir/common/portable/utils';
import { REPO_ROOT, readPortableTable } from '@sittir/codegen/grammars';
import { loadCorpusEntries } from '@sittir/codegen/corpus';
import type { PortableRows } from '@sittir/types';
import { bootstrapDir, isBootstrapped } from '../../codegen/src/bootstrap/bootstrap.ts';
import type { ProjectionEmitInput } from '../../codegen/src/emitters/inputs/portable-project.ts';
import { emitThroughPin } from '../../codegen/src/emitters/pinned/__tests__/support.ts';
import { projectionInputOf } from '../../codegen/src/emitters/projection-input.ts';
import { languageByName } from '../src/languages.ts';

const GRAMMARS = ['python', 'typescript'] as const;
const READ_GRAMMARS = (process.env.READ_GRAMMARS ?? 'python,typescript,rust,java,go').split(',');

/** The kinds with a slot that only their holder reads, java's type arguments of a call's member: by itself such a node stays raw, since a read of it would lose the slot. */
const READ_BY_THEIR_HOLDER: Readonly<Record<string, readonly string[]>> = { java: ['method_invocation_member'] };

mkdirSync(join(REPO_ROOT, 'packages/tools/node_modules/.cache'), { recursive: true });
const dir = mkdtempSync(join(REPO_ROOT, 'packages/tools/node_modules/.cache/portable-projection-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const rowsOf = async (grammar: string): Promise<PortableRows> => ((await import(join(REPO_ROOT, 'packages', grammar, 'src/portable/index.ts'))) as { rows: PortableRows }).rows;

const inputFor = (grammar: string, change: (table: PortableBuildTable) => PortableBuildTable = (table) => table) =>
	projectionInputOf(grammar, join(REPO_ROOT, 'packages', grammar, 'src'), join(REPO_ROOT, 'packages', grammar, '.sittir'), join(REPO_ROOT, 'packages', grammar, 'src/wrap.ts'), change(readPortableTable(grammar)!));

const emitted = (grammar: string, input: ProjectionEmitInput, extra = ''): string => {
	const moduleFile = join(dir, `${grammar}-project.ts`);
	const { text, diagnostics } = emitThroughPin('src/portable/project.ts', input);
	expect(diagnostics).toEqual([]);
	writeFileSync(moduleFile, text! + extra);
	return moduleFile;
};

const sameRead = (a: unknown, b: unknown): boolean => {
	if (hasKind(a) || hasKind(b)) return a === b;
	if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, i) => sameRead(item, b[i]));
	if (typeof a === 'object' && a !== null && typeof b === 'object' && b !== null) {
		const [keys, others] = [Object.keys(a), Object.keys(b)];
		return keys.length === others.length && keys.every((key) => key in b && sameRead((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
	}
	return a === b;
};

const firstDifference = (a: unknown, b: unknown, kindName: (kind: number) => string | undefined, at = ''): string | undefined => {
	if (sameRead(a, b)) return undefined;
	if (Array.isArray(a) && Array.isArray(b)) {
		for (let i = 0; i < Math.max(a.length, b.length); i++) {
			const found = firstDifference(a[i], b[i], kindName, at);
			if (found !== undefined) return found;
		}
	}
	if (typeof a === 'object' && a !== null && typeof b === 'object' && b !== null && !hasKind(a) && !hasKind(b)) {
		const path = (a as { $path?: string }).$path ?? (b as { $path?: string }).$path ?? at;
		for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
			const found = firstDifference((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], kindName, path);
			if (found !== undefined) return found;
		}
	}
	const label = (value: unknown): string => (hasKind(value) ? `node ${kindName(value.$type)}` : value === undefined ? 'absent' : show(value).slice(0, 50));
	return `${at}: today ${label(a)} / generated ${label(b)}`;
};

const show = (value: unknown): string => inspect(value, { depth: 6, breakLength: 160, customInspect: false });

const member = (text: string): string => `class C:\n${text}`;

const ERROR_SOURCES: Readonly<Record<string, readonly string[]>> = {
	rust: [
		'fn f(#[a] #[b] x: i32) { }\n',
		'fn f() { g(1, $); }\n',
		'enum E { A, $ }\n',
		'struct S(u8, $);\n',
		'fn f(a: u8, $) {}\n',
		'struct S { a: u8, $ }\n',
		'fn f() { [1, $]; }\n',
		'fn f() { (1, $); }\n',
		'fn f() { S { a: 1, $ }; }\n',
		'fn f() { let (a, $) = b; }\n',
		'fn f<T, $>() {}\n',
		'use a::{b, $};\n',
		'fn f() { match a { b => 1, $ } }\n'
	],
	python: [
		'f(1, $)\n',
		'[1, $]\n',
		'(1, $)\n',
		'{1, $}\n',
		'{a: 1, $}\n',
		'def f(a, $):\n    pass\n',
		'import a, $\n',
		'from a import b, $\n',
		'global a, $\n',
		'class C(A, $):\n    pass\n'
	],
	typescript: [
		'f(1, #);\n',
		'f(1, ));\n',
		'[1, #];\n',
		'({ a: 1, # });\n',
		'function f(a, #) {}\n',
		'import { a, # } from "b";\n',
		'enum E { A, # }\n',
		'let a = 1, #;\n',
		'let a: [b, #];\n',
		'interface I { a: b; # }\n'
	],
	go: [
		'package p\nfunc f() { g(1, $) }\n',
		'package p\nfunc f(a int, $) {}\n',
		'package p\nvar a = []int{1, $}\n',
		'package p\ntype S struct { a int; $ }\n',
		'package p\nvar a, $ = 1, 2\n',
		'package p\ntype I interface { m(); $ }\n'
	],
	java: [
		'class C { void f() { g(1, #); } }\n',
		'class C { void f(int a, #) {} }\n',
		'class C { int[] a = {1, #}; }\n',
		'enum E { A, # }\n',
		'class C { int a = 1, #; }\n',
		'class C<T, #> {}\n'
	]
};

const STRAY: Readonly<Record<string, readonly string[]>> = {
	rust: ['$', '?', ')', ',', '='],
	python: ['$', '?', ')', ',', '='],
	go: ['$', '?', ')', ',', '='],
	typescript: ['#', '?', ')', ',', '='],
	java: ['#', '?', ')', ',', '=']
};

function brokenSources(grammar: string, count: number): readonly { readonly source: string; readonly stray: string }[] {
	let state = 7932;
	const random = (): number => {
		state = (state * 1103515245 + 12345) & 0x7fffffff;
		return state / 0x7fffffff;
	};
	const corpus = loadCorpusEntries(grammar)
		.map((entry) => entry.source)
		.filter((source) => source.length < 2500);
	const made: { source: string; stray: string }[] = [];
	while (made.length < count) {
		const base = corpus[Math.floor(random() * corpus.length)]!;
		const cuts = [...base.matchAll(/(?<=[\s,;([{])|(?=[\s,;)\]}])/g)].map((found) => found.index);
		if (cuts.length === 0) continue;
		const at = cuts[Math.floor(random() * cuts.length)]!;
		const stray = STRAY[grammar]![Math.floor(random() * STRAY[grammar]!.length)]!;
		made.push({ source: `${base.slice(0, at)} ${stray} ${base.slice(at)}`, stray });
	}
	return made;
}

const LABELLED_LOOPS = [
	'b: for (;;) { x; }\n',
	'b: for (const a of c) { x; }\n',
	'b: while (y) { x; }\n',
	'b: do { x; } while (y);\n'
];

const GETTER_CASES = [
	member('    @property\n    def x(self):\n        return 1\n'),
	member('    @property\n    @typing.override\n    async def x(self) -> int:\n        """doc"""\n        @property\n        def y(self):\n            pass\n'),
	member('    @override\n    @property\n    @functools.cached\n    def x(self) -> List[int]:\n        return []\n'),
	member('    @property\n    def x(self): return 1\n'),
	member('    @property\n    def x[T](self) -> T:\n        pass\n'),
	member('    @property\n    def x(self, other):\n        return 1\n'),
	member('    @property\n    def x():\n        return 1\n'),
	member('    @property\n    @staticmethod\n    def x(self):\n        return 1\n'),
	member('    @property\n    def __x(self):\n        return 1\n'),
	member('    @x.setter\n    def x(self, value):\n        pass\n')
];

describe.skipIf(!isBootstrapped(bootstrapDir()))('the generated portable reader', () => {
	for (const grammar of GRAMMARS)
		it(`names the path the table's classifier names for every record of the ${grammar} corpus, walked through each slot's stored values`, async () => {
			const rows = await rowsOf(grammar);
			const { pathOf } = (await import(emitted(grammar, { ...(await inputFor(grammar)), retain: ['pathOf'] }, '\nexport { pathOf };\n'))) as { pathOf: (node: unknown) => string | undefined };
			const classify = classifierOf(rows);
			for (const nodeStorage of ['object', 'arena'] as const) {
				using engine = await createEngine(await languageByName(grammar), { api: 'strict', nodeStorage });
				const differ: string[] = [];
				const seen = new Set<object>();
				const visit = (node: unknown): void => {
					if (!hasKind(node) || seen.has(node)) return;
					seen.add(node);
					const want = classify(node);
					const got = pathOf(node);
					if (want !== got) differ.push(`${nodeStorage} kind ${node.$type}: ${want} / ${got}`);
					for (const [accessor, , keyword, storage, , blank, spellings] of rows.querySlots[node.$type] ?? [])
						for (const item of keyword !== undefined || blank !== undefined || spellings !== undefined ? accessedValues(node, accessor) : storedValues(node, accessor, storage)) visit(item);
				};
				for (const { source } of loadCorpusEntries(grammar)) visit(engine.parse(source));
				expect(seen.size).toBeGreaterThan(0);
				expect(differ.slice(0, 8)).toEqual([]);
			}
		}, 300_000);

	it('emits a reader with no binding, parameter or import that nothing reads', async () => {
		const linted = mkdtempSync(join(tmpdir(), 'portable-projection-lint-'));
		const file = join(linted, 'project.ts');
		copyFileSync(emitted('python', await inputFor('python')), file);
		const { stdout, stderr, status } = spawnSync(join(REPO_ROOT, 'node_modules', '.bin', 'oxlint'), ['-c', join(REPO_ROOT, 'oxlint.config.ts'), '--deny-warnings', 'project.ts'], { cwd: linted, encoding: 'utf8' });
		expect(stdout.split('\n').filter((line) => line.includes('no-unused-vars')).slice(0, 5)).toEqual([]);
		rmSync(linted, { recursive: true, force: true });
		expect(status, stdout + stderr).toBe(0);
	}, 300_000);

	it('reads a node through the arm its text pick chooses, and every other node through the rest', async () => {
		const path = 'declaration.member.method';
		const input = await inputFor('python', (table) => {
			const [method] = table.paths[path]!.arms;
			const picked = { ...method!, when: [{ slot: 'name', texts: ['pick'] }, ...method!.when] };
			const rest = { ...method!, slots: method!.slots.filter((slot) => slot.name !== 'returnType') };
			return { ...table, paths: { ...table.paths, [path]: { ...table.paths[path]!, arms: [picked, rest] } } };
		});
		const { project } = (await import(emitted('python-text-pick', input))) as { project: (node: unknown) => unknown };
		using engine = await createEngine(await languageByName('python'), { api: 'strict' });
		const file = project(engine.parse('class C:\n    def pick(self) -> int:\n        pass\n    def other(self) -> int:\n        pass\n')) as { statements: { members: unknown[] }[] };
		const [first, second] = file.statements[0]!.members;
		expect(first).toMatchObject({ $path: path, name: 'pick', returnType: expect.anything() });
		expect(second).not.toMatchObject({ $path: path, returnType: expect.anything() });
	}, 120_000);

	it('carries the container of a carried node where the container holds something beside it', async () => {
		const path = 'declaration.member.method';
		const input = await inputFor('typescript', (table) => ({
			...table,
			paths: { ...table.paths, [path]: { ...table.paths[path]!, arms: table.paths[path]!.arms.map((arm) => ({ ...arm, slots: arm.slots.filter((slot) => slot.name !== 'returnType') })) } }
		}));
		const { project } = (await import(emitted('typescript-carried', input))) as { project: (node: unknown, carried: (node: unknown, carry: unknown) => void) => unknown };
		using engine = await createEngine(await languageByName('typescript'), { api: 'strict' });
		const carriedFrom = (source: string) => {
			const carries: { text: string; carry: unknown }[] = [];
			project(engine.parse(source), (node, carry) => carries.push({ text: String(engine.render(node as never)), carry }));
			return carries;
		};
		const carry = { reason: 'unread', slot: 'returnType' };
		expect(carriedFrom('class C {\n  @dec\n  m(): T {}\n}\n')).toEqual([{ text: expect.stringContaining('@dec'), carry }]);
		expect(carriedFrom('class C {\n  m(): T {}\n}\n')).toEqual([{ text: 'm(): T {}', carry }]);
	}, 120_000);

	it('refuses a grammar whose root kind has no file arm', async () => {
		const input = await inputFor('python');
		expect(emitThroughPin('src/portable/project.ts', input).diagnostics).toEqual([]);
		const { diagnostics } = emitThroughPin('src/portable/project.ts', { ...input, root: input.root + 1 });
		expect(diagnostics.map((found) => found.code)).toEqual(['portable-emit-no-root-arm']);
		const other = { ...input, arms: input.arms.map((arm) => (arm.path === 'file' ? { ...arm, kind: input.root + 1 } : arm)) };
		expect(emitThroughPin('src/portable/project.ts', other).diagnostics.map((found) => found.code)).toEqual(['portable-emit-no-root-arm']);
	}, 300_000);

	it.each(READ_GRAMMARS)('reads every %s node a file read reaches, projected alone, as the file read did, in both storages', async (grammar) => {
		const rows = await rowsOf(grammar);
		const { text } = emitThroughPin('src/portable/project.ts', await inputFor(grammar));
		const tapped = `${text!.replace('const readNode = (', 'const readNodeUntapped = (')}\nconst readNode = (...args: any[]): any => {\n  const result = (readNodeUntapped as any)(...args);\n  const tap = (globalThis as any).projectionTap;\n  if (tap !== undefined && !tap.has(args[0])) tap.set(args[0], { result, given: args[1] !== undefined || (args[2] !== undefined && args[2].length > 0) || args[4] === 2 || args[5] !== undefined || args[6] !== undefined });\n  return result;\n};\n`;
		writeFileSync(join(dir, `${grammar}-subtree.ts`), tapped);
		const { project } = (await import(join(dir, `${grammar}-subtree.ts`))) as { project: (value: unknown, carried?: (node: { $type: number }, carry: { readonly reason?: string }) => void) => unknown };
		const unreached = new Map<string, number>();
		const differing = new Map<string, number>();
		const given = new Map<string, number>();
		const keptAlone = new Set<string>();
		let projected = 0;
		for (const nodeStorage of ['object', 'arena'] as const) {
			using engine = await createEngine(await languageByName(grammar), { api: 'strict', nodeStorage });
			for (const { source } of loadCorpusEntries(grammar)) {
				const root = engine.parse(source);
				const walked: { readonly $type: number }[] = [];
				const seen = new Set<object>();
				const visit = (node: unknown): void => {
					if (!hasKind(node) || seen.has(node)) return;
					seen.add(node);
					walked.push(node);
					for (const [accessor, , keyword, storage, , blank, spellings] of rows.querySlots[node.$type] ?? [])
						for (const item of keyword !== undefined || blank !== undefined || spellings !== undefined ? accessedValues(node, accessor) : storedValues(node, accessor, storage)) visit(item);
				};
				visit(root);
				const reached = new Map<object, { readonly result: unknown; readonly given: boolean }>();
				(globalThis as { projectionTap?: Map<object, { readonly result: unknown; readonly given: boolean }> }).projectionTap = reached;
				try {
					project(root);
				} finally {
					(globalThis as { projectionTap?: Map<object, { readonly result: unknown; readonly given: boolean }> }).projectionTap = undefined;
				}
				for (const node of walked) {
					const kind = engine.trivia.kindName(node.$type) ?? String(node.$type);
					if (!reached.has(node)) {
						unreached.set(kind, (unreached.get(kind) ?? 0) + 1);
						continue;
					}
					if (reached.get(node)!.given) {
						given.set(kind, (given.get(kind) ?? 0) + 1);
						continue;
					}
					let kept = false;
					const alone = project(node, (held, { reason }) => {
						kept ||= held === node && reason === 'unread';
					});
					if (kept && !hasKind(reached.get(node)!.result)) {
						keptAlone.add(kind);
						continue;
					}
					projected += 1;
					if (!sameRead(alone, reached.get(node)!.result)) differing.set(kind, (differing.get(kind) ?? 0) + 1);
				}
			}
		}
		const listing = [...unreached].sort(([, a], [, b]) => b - a).map(([kind, count]) => `${kind} ${count}`);
		console.log(`SUBTREES ${grammar}: ${projected} nodes projected alone; ${listing.length} kinds no file read reaches (no parity claimed; go's top-level declarations stay unreached until the source_file arms are claimed): ${listing.slice(0, 12).join(', ')}`);
		if (differing.size > 0) console.log(`DIFFERING ${grammar}: ${JSON.stringify([...differing])}`);
		expect([...differing]).toEqual([]);
		expect([...keptAlone]).toEqual(READ_BY_THEIR_HOLDER[grammar] ?? []);
	}, 900_000);

	it('answers for a recovered node projected on its own, and for its own read when a callback projects again', async () => {
		const { text } = emitThroughPin('src/portable/project.ts', await inputFor('rust'));
		writeFileSync(join(dir, 'rust-root-reader.ts'), text!);
		const { project } = (await import(join(dir, 'rust-root-reader.ts'))) as { project: (value: unknown, carried?: (node: { $type: number }, carry: unknown) => void) => unknown };
		for (const nodeStorage of ['object', 'arena'] as const) {
			using engine = await createEngine(await languageByName('rust'), { api: 'strict', nodeStorage });
			const carries = (value: unknown, also?: () => void): string[] => {
				const found: string[] = [];
				project(value, (node, carry) => {
					found.push(`${engine.trivia.kindName(node.$type)}:${(carry as { reason: string }).reason}`);
					also?.();
				});
				return found;
			};
			const [recovered] = engine.parse('fn f(: u8,b: i32) -> u8 { 1 }\n').$query().$descendants.ofType(engine.kinds.AttributedParameter);
			expect(carries(recovered)).toEqual(['attributed_parameter:error']);
			const calls = engine.parse('fn f() { g(1, $); h(2, $); }\n');
			const alone = carries(calls);
			expect(carries(calls, () => void project(engine.parse('')))).toEqual(alone);
		}
	});

	it.each(READ_GRAMMARS)('reads broken %s sources as today does, or keeps text today drops, in both storages', async (grammar) => {
		const { text } = emitThroughPin('src/portable/project.ts', await inputFor(grammar));
		writeFileSync(join(dir, `${grammar}-broken-reader.ts`), text!);
		const { project } = (await import(join(dir, `${grammar}-broken-reader.ts`))) as { project: (value: unknown, carried?: (node: { $type: number }, carry: unknown) => void) => unknown };
		const sources = brokenSources(grammar, 600);
		const worse: string[] = [];
		let broken = 0;
		for (const nodeStorage of ['object', 'arena'] as const) {
			using engine = await createEngine(await languageByName(grammar), { api: 'strict', nodeStorage });
			const runtime = await portableOn(engine);
			for (const { source, stray } of sources) {
				const root = engine.parse(source);
				if ((root.$errors?.length ?? 0) === 0) continue;
				broken += 1;
				const a = runtime.read(root, () => {});
				const b = project(root);
				if (sameRead(a, b)) continue;
				const kept = (value: unknown): { readonly strays: number; readonly text: number } | undefined => {
					try {
						const rendered = String(engine.render(runtime.build(value as never) as never));
						return { strays: rendered.split(stray).length - 1, text: rendered.replace(/\s+/g, '').length };
					} catch {
						return undefined;
					}
				};
				const [before, after] = [kept(a), kept(b)];
				const keepsMore = after !== undefined && (before === undefined || after.strays > before.strays || (after.strays === before.strays && after.text > before.text));
				if (!keepsMore) worse.push(`${nodeStorage} ${before?.strays}->${after?.strays} ${JSON.stringify(source)}`);
			}
		}
		expect(broken).toBeGreaterThan(600);
		expect(worse.slice(0, 6)).toEqual([]);
	}, 600_000);

	it.each(READ_GRAMMARS)('reads every %s corpus file as today does, in both storages', async (grammar) => {
		const input = await inputFor(grammar);
		const { text, diagnostics } = emitThroughPin('src/portable/project.ts', input);
		if (text === undefined) throw new Error(JSON.stringify(diagnostics.slice(0, 3)));
		expect(diagnostics).toEqual([]);
		writeFileSync(join(dir, `${grammar}-reader.ts`), text);
		if (process.env.KEEP_EMITTED !== undefined) writeFileSync(join(process.env.KEEP_EMITTED, `${grammar}-project.ts`), text);
		const { project } = (await import(join(dir, `${grammar}-reader.ts`))) as { project: (value: unknown, carried?: (node: { $type: number }, carry: unknown) => void) => unknown };
		const erring = ERROR_SOURCES[grammar] ?? [];
		const sources = [...(grammar === 'python' ? GETTER_CASES : []), ...(grammar === 'typescript' ? LABELLED_LOOPS : []), ...erring, ...loadCorpusEntries(grammar).map((entry) => entry.source)];
		const report = { files: 0, same: 0, kinds: new Map<string, number>() };
		for (const nodeStorage of ['object', 'arena'] as const) {
			using engine = await createEngine(await languageByName(grammar), { api: 'strict', nodeStorage });
			const today = (await portableOn(engine)).read;
			expect(erring.filter((source) => (engine.parse(source).$errors?.length ?? 0) === 0)).toEqual([]);
			for (const source of sources) {
				const root = engine.parse(source);
				const want: unknown[] = [];
				const got: unknown[] = [];
				const a = today(root, (node, carry) => want.push([engine.trivia.kindName(node.$type), (carry as { reason: string }).reason]));
				let b: unknown;
				let refusal: string | undefined;
				try {
					b = project(root, (node, carry) => got.push([engine.trivia.kindName(node.$type), (carry as { reason: string }).reason]));
				} catch (error) {
					refusal = (error as Error).message;
				}
				report.files += 1;
				if (refusal === undefined && sameRead(a, b) && isDeepStrictEqual(want, got)) report.same += 1;
				else {
					const signature = refusal ?? firstDifference(a, b, engine.trivia.kindName) ?? `carried ${show(want.find((entry, i) => !isDeepStrictEqual(entry, got[i])))} / ${show(got.find((entry, i) => !isDeepStrictEqual(entry, want[i])))}`;
					const tagged = `${signature.slice(0, 120)} @ ${JSON.stringify(source.slice(0, 90))}`; report.kinds.set(tagged, (report.kinds.get(tagged) ?? 0) + 1);
				}
			}
		}
		const top = [...report.kinds].sort(([, a], [, b]) => b - a).slice(0, 12).map(([signature, count]) => `${count}  ${signature}`);
		console.log(`PROJECTION ${grammar}: ${report.same}/${report.files} files equal;\n${top.join('\n')}`);
		expect(report.files - report.same).toBe(0);
	}, 600_000);
});
