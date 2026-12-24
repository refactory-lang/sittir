import { readFileSync } from 'node:fs';
import { createEngine } from '@sittir/common';
import { portableRuntime, scopeBuilders } from '@sittir/common/engine';
import { recordOf } from '@sittir/common/utils';
import type { PortableSlotRoute, PortableStructure } from '@sittir/types';
import { describe, expect, it } from 'vitest';
import { languageByName } from '../languages.ts';
import { loadCorpusEntries } from '../validate/common.ts';

const GRAMMARS = ['python', 'rust', 'typescript'] as const;

const STORAGES = ['object', 'arena'] as const;

const INTERPRETER_REFUSES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
	python: {
		'declaration.member.accessor.getter': "getter is spelled in its container's decorators",
		'declaration.member.method': 'method_declaration has no slot decorators',
		'declaration.member.method.static': "static is spelled in its container's decorators"
	}
};

type PathFunction = (structure: PortableStructure) => unknown;

type Outcome = { readonly text: string } | { readonly error: string };

const isStructure = (value: unknown): value is PortableStructure =>
	typeof value === 'object' && value !== null && !Array.isArray(value) && typeof (value as { readonly $path?: unknown }).$path === 'string';

function* structuresIn(value: unknown): Generator<PortableStructure> {
	if (Array.isArray(value)) for (const item of value) yield* structuresIn(item);
	else if (isStructure(value)) {
		yield value;
		for (const [key, member] of Object.entries(value)) if (!key.startsWith('$')) yield* structuresIn(member);
	}
}

const outcomeOf = (run: () => string): Outcome => {
	try {
		return { text: run() };
	} catch (error) {
		return { error: error instanceof Error ? error.message : String(error) };
	}
};

const generatedBuild = async (grammar: (typeof GRAMMARS)[number] | 'java' | 'go'): Promise<unknown> => ((await import(`../../../${grammar}/src/portable/build.ts`)) as { readonly portableBuild: unknown }).portableBuild;

const functionAt = (generated: object, path: string): unknown =>
	path
		.split('.')
		.reduce<unknown>((at, segment) => ((typeof at === 'object' || typeof at === 'function') && at !== null && Object.hasOwn(at, segment) ? (at as Record<string, unknown>)[segment] : undefined), generated);

const textOrRefused = (render: (node: never) => { toString(): string }, run: () => unknown): string => {
	const result = outcomeOf(() => render(run() as never).toString());
	return 'text' in result ? result.text : 'refused';
};

type RootTable = { readonly build: { readonly paths: Readonly<Record<string, { readonly root: boolean; readonly arms: readonly { readonly scalar?: string }[] }>> } };

const EDGE_SCALARS: readonly (number | bigint)[] = [-0, -1, -1.5, Number.NaN, Number.POSITIVE_INFINITY, 1.5, 2, 2n, -2n, 2 ** 60];

describe.each(GRAMMARS)('the generated portable build of %s, on a number path', (grammar) => {
	it('builds or refuses every edge value as the interpreter does', async () => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const portableBuild = (await generatedBuild(grammar)) as object;
		const { build: table } = (await import(`../../../${grammar}/src/portable/table.ts`)) as RootTable;
		const generated = scopeBuilders(engine, portableBuild);
		const outcome = (run: () => unknown): string => textOrRefused((node) => engine.render(node), run);
		const numberPaths = Object.entries(table.paths).filter(([, row]) => row.root && row.arms.some((arm) => arm.scalar !== undefined)).map(([path]) => path);
		const differences = numberPaths.flatMap((path) => {
			const run = functionAt(generated, path);
			if (typeof run !== 'function') return [];
			return EDGE_SCALARS.flatMap((value) => {
				const structure = { $path: path, $value: value };
				const [built, interpreted] = [outcome(() => (run as PathFunction)(structure)), outcome(() => runtime.build(structure))];
				return built === interpreted ? [] : [`${path} ${Object.is(value, -0) ? '-0' : typeof value === 'bigint' ? `${value}n` : String(value)}: generated ${JSON.stringify(built)}, interpreter ${JSON.stringify(interpreted)}`];
			});
		});
		expect(differences).toEqual([]);
	});
});

describe('a path with no kind of its own, built by its value', () => {
	const PATHS = { python: ['literal.boolean', 'literal.number'], rust: ['literal.number'], typescript: ['literal.boolean'] } as const;

	it.each(GRAMMARS)('%s: builds each value as the path under it that takes it, and refuses any other, alike in both builds', async (grammar) => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild(grammar)) as object);
		const written = PATHS[grammar].flatMap(($path) =>
			[true, false, ...EDGE_SCALARS].map(($value) => {
				const given: PortableStructure = { $path, $value };
				const [byRuntime, byFunction] = [() => runtime.build(given), () => (functionAt(generated, $path) as PathFunction)(given)].map((run) => textOrRefused(engine.render, run));
				expect(byFunction, `${$path} ${String($value)}`).toBe(byRuntime);
				return byFunction;
			})
		);
		expect(written.filter((text) => text !== 'refused').length).toBeGreaterThan(1);
	});

	it('python: is refused with a slot no path of a value has, in both builds', async () => {
		const given = { $path: 'literal.number', $value: 42, name: 'x' } as unknown as PortableStructure;
		using engine = await createEngine(await languageByName('python'), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild('python')) as object);
		expect(() => runtime.build(given)).toThrow();
		expect(() => (functionAt(generated, given.$path) as PathFunction)(given)).toThrow('literal.number has no slot name');
	});
});

describe.each(GRAMMARS)('the generated portable build of %s, given a key no arm routes', (grammar) => {
	it('refuses it on every root path as the interpreter does, a text input in its object form included', async () => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const portableBuild = (await generatedBuild(grammar)) as object;
		const { build: table } = (await import(`../../../${grammar}/src/portable/table.ts`)) as RootTable;
		const generated = scopeBuilders(engine, portableBuild);
		const outcome = (run: () => unknown): string => textOrRefused((node) => engine.render(node), run);
		const compared = Object.entries(table.paths).filter(([path, row]) => row.root && typeof functionAt(generated, path) === 'function');
		const differences = compared.flatMap(([path]) => {
			const structure = { $path: path, $value: 'x', unexpected: 'y' };
			const [built, interpreted] = [outcome(() => (functionAt(generated, path) as PathFunction)(structure)), outcome(() => runtime.build(structure))];
			return built === interpreted ? [] : [`${path}: generated ${JSON.stringify(built)}, interpreter ${JSON.stringify(interpreted)}`];
		});
		expect(compared.length).toBeGreaterThan(0);
		expect(differences).toEqual([]);
	});
});

type NonEmptyTable = {
	readonly build: {
		readonly paths: Readonly<
			Record<string, { readonly root: boolean; readonly arms: readonly { readonly owners?: unknown; readonly slots: readonly { readonly name: string; readonly minimum?: 1 | 2 }[] }[] }>
		>;
	};
};

describe.each(GRAMMARS)('the portable builds of %s, given an empty list where every route holds at least one element', (grammar) => {
	it('refuse it in both builds, the interpreter naming the slot and the fewest items it takes', async () => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const portableBuild = (await generatedBuild(grammar)) as object;
		const { build: table } = (await import(`../../../${grammar}/src/portable/table.ts`)) as NonEmptyTable;
		const generated = scopeBuilders(engine, portableBuild);
		const render = (node: unknown): string => engine.render(node as never).toString();
		const minimums = new Map(
			Object.entries(table.paths).flatMap(([path, row]) => {
				if (!row.root) return [];
				const names = new Set(row.arms.flatMap((arm) => arm.slots.map((route) => route.name)));
				return [...names].flatMap((name): readonly (readonly [string, number])[] => {
					const routing = row.arms.filter((arm) => arm.slots.some((route) => route.name === name));
					const filled = routing.every((arm) => arm.owners === undefined && arm.slots.every((route) => route.name !== name || route.minimum !== undefined));
					return filled ? [[`${path}.${name}`, Math.min(...routing.flatMap((arm) => arm.slots.flatMap((route) => (route.name === name ? [route.minimum!] : []))))]] : [];
				});
			})
		);
		const seen = new Set<string>();
		const differences: string[] = [];
		for (const { source } of loadCorpusEntries(grammar))
			for (const structure of structuresIn(runtime.read(engine.parse(source))))
				for (const [name, value] of Object.entries(structure)) {
					const slot = `${structure.$path}.${name}`;
					const minimum = minimums.get(slot);
					if (minimum === undefined || seen.has(slot) || !Array.isArray(value) || value.length === 0) continue;
					seen.add(slot);
					const emptied = { ...structure, [name]: [] };
					const interpreted = outcomeOf(() => render(runtime.build(emptied)));
					if (!('error' in interpreted) || !interpreted.error.endsWith(`${structure.$path}: ${name} requires at least ${minimum === 1 ? 'one element' : 'two elements'}`)) differences.push(`${slot}: interpreter ${JSON.stringify(interpreted)}`);
					const run = functionAt(generated, structure.$path);
					if (typeof run !== 'function') continue;
					const built = outcomeOf(() => render((run as PathFunction)(emptied)));
					if (!('error' in built)) differences.push(`${slot}: generated ${JSON.stringify(built)}`);
				}
		expect(seen.size).toBeGreaterThan(0);
		expect(differences).toEqual([]);
	});
});

type ListTable = {
	readonly build: {
		readonly paths: Readonly<Record<string, { readonly root: boolean; readonly arms: readonly { readonly slots: readonly { readonly name: string; readonly list?: boolean; readonly emptyContainer?: true }[] }[] }>>;
	};
};

describe.each(GRAMMARS)('the portable builds of %s, given an absent list slot', (grammar) => {
	it('build it as the empty list where every arm routes it with no empty container stamped, never as the empty container where every route stamps one, and alike in both builds', async () => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const portableBuild = (await generatedBuild(grammar)) as object;
		const { build: table } = (await import(`../../../${grammar}/src/portable/table.ts`)) as ListTable;
		const generated = scopeBuilders(engine, portableBuild);
		const render = (node: unknown): string => engine.render(node as never).toString();
		const outcome = (run: () => unknown): string => {
			const result = outcomeOf(() => render(run()));
			return 'text' in result ? result.text : 'refused';
		};
		const seen = new Set<string>();
		const stamped = new Set<string>();
		const differences: string[] = [];
		for (const { source } of loadCorpusEntries(grammar))
			for (const structure of structuresIn(runtime.read(engine.parse(source)))) {
				const row = table.paths[structure.$path];
				if (row?.root !== true) continue;
				for (const [name, value] of Object.entries(structure)) {
					const slot = `${structure.$path}.${name}`;
					const routes = row.arms.flatMap((arm) => arm.slots.filter((route) => route.name === name));
					if (seen.has(slot) || !Array.isArray(value) || routes.length === 0 || !routes.every((route) => route.list === true)) continue;
					const stamping = routes.filter((route) => route.emptyContainer === true).length;
					if (stamping !== 0 && stamping !== routes.length) continue;
					seen.add(slot);
					if (stamping !== 0) stamped.add(slot);
					const asEmpty = stamping === 0 && row.arms.every((arm) => arm.slots.some((route) => route.name === name));
					const { [name]: _, ...absent } = structure;
					const emptied = { ...structure, [name]: [] };
					const run = functionAt(generated, structure.$path);
					const builds: readonly (readonly [string, (structure: PortableStructure) => unknown])[] = [
						['interpreter', (s) => runtime.build(s)],
						...(typeof run === 'function' ? [['generated', run as PathFunction] as const] : [])
					];
					const outcomes = builds
						.map(([build, of]) => [build, outcome(() => of(absent as PortableStructure)), outcome(() => of(emptied))] as const);
					for (const [build, whenAbsent, whenEmpty] of outcomes)
						if ((asEmpty && whenAbsent !== whenEmpty) || (stamping !== 0 && whenAbsent !== 'refused' && whenAbsent === whenEmpty))
							differences.push(`${slot}: ${build} builds absent as ${JSON.stringify(whenAbsent)}, empty as ${JSON.stringify(whenEmpty)}`);
					if (outcomes.length === 2 && outcomes[0]![1] !== outcomes[1]![1])
						differences.push(`${slot}: absent builds ${JSON.stringify(outcomes[0]![1])} in the interpreter, ${JSON.stringify(outcomes[1]![1])} generated`);
				}
			}
		expect(seen.size).toBeGreaterThan(0);
		if (grammar === 'typescript') expect(stamped.size).toBeGreaterThan(0);
		expect(differences).toEqual([]);
	});
});

describe('a list read through a container that may be left out, where the list may be empty', () => {
	it.each([
		['namespace M {}\n', 'declaration.module', 'statements', [], 'namespace M {}'],
		['declare module "m";\n', 'declaration.module.external', 'statements', undefined, 'declare module "m"'],
		['declare module "m" {}\n', 'declaration.module.external', 'statements', [], 'declare module "m" {}'],
		['new Foo();\n', 'expression.call.construct', 'arguments', [], 'new Foo()']
	] as const)('typescript: %j reads its %s %s as %j, and both builds render it back to a text that rereads the same', async (source, path, slot, read, rendered) => {
		using engine = await createEngine(await languageByName('typescript'), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild('typescript')) as object);
		const readAt = (text: string) => [...structuresIn(runtime.read(engine.parse(text)))].find((candidate) => candidate.$path === path)!;
		const structure = readAt(source);
		expect(slot in structure).toBe(read !== undefined);
		expect((structure as Readonly<Record<string, unknown>>)[slot]).toEqual(read);
		expect(engine.render(runtime.build(structure) as never).toString()).toBe(rendered);
		expect(engine.render((functionAt(generated, path) as PathFunction)(structure) as never).toString()).toBe(rendered);
		expect(readAt(`${rendered}\n`)).toEqual(structure);
	});

	it('rust: a list the grammar requires non-empty inside a container that may be left out still reads [] when the container is absent', async () => {
		using engine = await createEngine(await languageByName('rust'), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const { build: table } = (await import('../../../rust/src/portable/table.ts')) as { readonly build: { readonly paths: Readonly<Record<string, { readonly arms: readonly { readonly slots: readonly { readonly name: string; readonly emptyContainer?: true }[] }[] }>> } };
		expect(table.paths['declaration.type_parameter']!.arms.flatMap((arm) => arm.slots.filter((route) => route.name === 'bounds' && route.emptyContainer === true))).toEqual([]);
		const parameter = [...structuresIn(runtime.read(engine.parse('fn f<T>() {}\n')))].find((candidate) => candidate.$path === 'declaration.type_parameter')!;
		expect(parameter).toEqual({ $path: 'declaration.type_parameter', name: 'T', bounds: [] });
	});
});

describe('a mapping pattern, whose last position alone takes a double-starred name', () => {
	it.each([
		[['pair', 'rest'], '{"a": 1, **rest}'],
		[['pair', 'pair'], '{"a": 1, "a": 1}'],
		[['rest'], '{**rest}'],
		[[], '{}'],
		[['rest', 'pair'], 'refused'],
		[['rest', 'rest'], 'refused']
	] as const)('python: elements %j build alike in both builds, as %s', async (order, expected) => {
		using engine = await createEngine(await languageByName('python'), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild('python')) as object);
		const path = 'pattern.expression.collection.map';
		const read = [...structuresIn(runtime.read(engine.parse('match x:\n    case {"a": 1, **rest}:\n        pass\n')))].find((candidate) => candidate.$path === path)! as PortableStructure & { readonly elements: readonly [unknown, unknown] };
		const [pair, rest] = read.elements;
		const structure = { ...read, elements: order.map((element) => ({ pair, rest })[element]) };
		const render = (node: never) => engine.render(node);
		expect(textOrRefused(render, () => runtime.build(structure))).toBe(expected);
		expect(textOrRefused(render, () => (functionAt(generated, path) as PathFunction)(structure))).toBe(expected);
	});
});

describe('an index signature, whose brackets hold its name and its index type', () => {
	it.each(['interface I { [k: string]: number }\n', 'interface I { readonly [k: string]: T }\n', 'type M = { [k: string]: number };\n'])('typescript: %j builds it through both builds, as the text its read came from', async (source) => {
		using engine = await createEngine(await languageByName('typescript'), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild('typescript')) as object);
		const path = 'declaration.member.signature.index';
		const structure = [...structuresIn(runtime.read(engine.parse(source)))].find((candidate) => candidate.$path === path)!;
		expect(Object.keys(structure)).toEqual(expect.arrayContaining(['name', 'indexType', 'type']));
		const text = engine.render(runtime.build(structure) as never).toString();
		expect(source).toContain(text);
		expect(engine.render((functionAt(generated, path) as PathFunction)(structure) as never).toString()).toBe(text);
	});
});

describe('a lambda, whose block body holds statements and whose expression body stays body', () => {
	const LAMBDA_SLOTS = ['body', 'statements', 'trailingExpression'] as const;
	const inSource: Readonly<Record<(typeof GRAMMARS)[number], (lambda: string) => string>> = {
		python: (lambda) => `a = ${lambda}\n`,
		rust: (lambda) => `let a = ${lambda};\n`,
		typescript: (lambda) => `const a = ${lambda};\n`
	};
	const lambdaIn = (runtime: { read(tree: never): unknown }, engine: { parse(source: string): unknown }, source: string): PortableStructure =>
		[...structuresIn(runtime.read(engine.parse(source) as never))].find((candidate) => candidate.$path === 'expression.lambda')!;
	const shapeOf = (lambda: PortableStructure): Readonly<Record<string, number | 'one'>> => {
		const held = lambda as unknown as Readonly<Record<string, unknown>>;
		return Object.fromEntries(LAMBDA_SLOTS.filter((slot) => slot in held).map((slot) => [slot, Array.isArray(held[slot]) ? held[slot].length : 'one']));
	};

	it.each([
		['typescript', '() => { x(); }', { statements: 1 }, '() => {\n  x();\n}'],
		['typescript', '() => {}', { statements: 0 }, '() => {}'],
		['typescript', '(x) => x + 1', { body: 'one' }, '(x) => x + 1'],
		['rust', '|| { g(); 1 }', { statements: 1, trailingExpression: 'one' }, '| | {\n    g();\n    1\n}'],
		['rust', '|| {}', { statements: 0 }, '| | {}'],
		['rust', '|| -> i32 { 1 }', { statements: 0, trailingExpression: 'one' }, '| | -> i32 {\n    1\n}'],
		['rust', '|| 1', { body: 'one' }, '| | 1'],
		['rust', 'move |x| unsafe { x }', { body: 'one' }, 'move |x| unsafe {\n    x\n}'],
		['python', 'lambda x: x + 1', { body: 'one' }, 'lambda x: x + 1']
	] as const)('%s: %j reads %j, and both builds render it back to a text that rereads the same', async (grammar, text, shape, rendered) => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild(grammar)) as object);
		const lambda = lambdaIn(runtime, engine, inSource[grammar](text));
		const run = functionAt(generated, 'expression.lambda') as PathFunction | undefined;
		expect(shapeOf(lambda)).toEqual(shape);
		expect(engine.render(runtime.build(lambda) as never).toString()).toBe(rendered);
		expect(outcomeOf(() => engine.render(run!(lambda) as never).toString())).toEqual({ text: rendered });
		expect(lambdaIn(runtime, engine, inSource[grammar](rendered))).toEqual(lambda);
	});

	it.each([
		['typescript', '() => { x(); }', '(x) => x + 1'],
		['rust', '|| { g(); }', '|| 1']
	] as const)('%s: both builds refuse an input that states a block body and an expression body', async (grammar, block, expression) => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild(grammar)) as object);
		const { body } = lambdaIn(runtime, engine, inSource[grammar](expression)) as unknown as { readonly body: unknown };
		const both = { ...lambdaIn(runtime, engine, inSource[grammar](block)), body } as PortableStructure;
		const render = engine.render.bind(engine) as (node: never) => { toString(): string };
		const run = functionAt(generated, 'expression.lambda') as PathFunction | undefined;
		expect(textOrRefused(render, () => runtime.build(both))).toBe('refused');
		if (run !== undefined) expect(textOrRefused(render, () => run(both))).toBe('refused');
	});

	it.each([
		['|| { g(); 1 }'],
		['|| { a; 1 }'],
		['|| {}'],
		['|| 1'],
		['|| -> i32 { 1 }']
	] as const)('rust: %s builds the closure kind its text parses to', async (text) => {
		using engine = await createEngine(await languageByName('rust'), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild('rust')) as object);
		const run = functionAt(generated, 'expression.lambda') as PathFunction;
		const { build: table } = (await import('../../../rust/src/portable/table.ts')) as { readonly build: { readonly paths: Readonly<Record<string, { readonly arms: readonly { readonly kind: number }[] }>> } };
		const closures = new Set(table.paths['expression.lambda']!.arms.map((arm) => arm.kind));
		const childrenOf = (node: unknown): readonly unknown[] => (engine as unknown as { query(item: unknown): { readonly $children: readonly unknown[] } }).query(node).$children;
		const parsedKind = (node: unknown): number | undefined => {
			if (typeof node === 'number') return undefined;
			const kind = (node as { readonly $type: number }).$type;
			return closures.has(kind) ? kind : childrenOf(node).map(parsedKind).find((found) => found !== undefined);
		};
		const source = inSource.rust(text);
		const parsed = parsedKind(engine.parse(source));
		const lambda = lambdaIn(runtime, engine, source);
		expect(parsed).toBeDefined();
		expect((runtime.build(lambda) as { readonly $type: number }).$type).toBe(parsed);
		expect((run(lambda) as { readonly $type: number }).$type).toBe(parsed);
	});
});

describe("a construction pattern, whose braces and parentheses are two kinds of one path", () => {
	const path = 'pattern.expression.call.construct';
	const constructIn = async (nodeStorage: (typeof STORAGES)[number]) => {
		const language = await languageByName('rust');
		const engine = await createEngine(language, { api: 'strict', nodeStorage });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild('rust')) as object);
		const readAt = (pattern: string) => [...structuresIn(runtime.read(engine.parse(`let ${pattern} = b;\n`)))].find((candidate) => candidate.$path === path)!;
		const construct = (language as unknown as { readonly is: { readonly portable: { readonly pattern: { readonly expression: { readonly call: { readonly construct: (node: unknown) => boolean } } } } } }).is.portable.pattern.expression.call.construct;
		const builds = (structure: PortableStructure): readonly (() => unknown)[] => [() => runtime.build(structure), () => (functionAt(generated, path) as PathFunction)(structure)];
		const expectBuilt = (structure: PortableStructure, text: string, kind: string): void => {
			for (const build of builds(structure)) {
				const built = build() as { readonly $type: number };
				expect(built.$type).toBe((engine.kinds as unknown as Readonly<Record<string, number>>)[kind]);
				expect(engine.render(built as never).toString()).toBe(text);
				expect(construct(built)).toBe(true);
				expect(readAt(text)).toEqual(structure);
			}
		};
		return { engine, readAt, builds, expectBuilt };
	};

	describe.each(STORAGES)('in %s storage', (nodeStorage) => {
		it.each([
			['S { a }', 'StructPattern'],
			['S {}', 'StructPattern'],
			['S { .. }', 'StructPattern'],
			['m::S { a }', 'StructPattern'],
			['m::S {}', 'StructPattern'],
			['S()', 'TupleStructPattern'],
			['S(a)', 'TupleStructPattern'],
			['S(..)', 'TupleStructPattern'],
			['m::S()', 'TupleStructPattern'],
			['m::S(a)', 'TupleStructPattern']
		] as const)('rust: %s reads pattern.expression.call.construct, and both builds make the kind it parses to and render it back', async (text, kind) => {
			const { engine, readAt, expectBuilt } = await constructIn(nodeStorage);
			using _ = engine;
			expectBuilt(readAt(text), text, kind);
		});

		it.each([
			['S {}', 'fields', 'StructPattern'],
			['S()', 'arguments', 'TupleStructPattern']
		] as const)('rust: %s reads its empty list as given, empty', async (text, list, kind) => {
			const { engine, readAt, expectBuilt } = await constructIn(nodeStorage);
			using _ = engine;
			expect(readAt(text)).toEqual({ $path: path, type: 'S', [list]: [] });
			expectBuilt({ $path: path, type: 'S', [list]: [] } as PortableStructure, text, kind);
		});

		it.each([
			[{ fields: ['a'] }, 'S { a }', 'StructPattern'],
			[{ arguments: ['a'] }, 'S(a)', 'TupleStructPattern']
		] as const)('rust: %j with type S builds %s', async (lists, text, kind) => {
			const { engine, expectBuilt, readAt } = await constructIn(nodeStorage);
			using _ = engine;
			const read = readAt(text);
			expectBuilt({ $path: path, type: 'S', ...Object.fromEntries(Object.keys(lists).map((list) => [list, read[list]])) } as PortableStructure, text, kind);
		});

		it.each(['S::<i32> { a }', 'S::<i32> { .. }'])('rust: %s builds back through both builds, in braces, with its type arguments', async (text) => {
			const { engine, expectBuilt, readAt } = await constructIn(nodeStorage);
			using _ = engine;
			expectBuilt(readAt(text) as PortableStructure, text, 'StructPattern');
		});

		it.each([
			['neither list', {}],
			['both lists', { fields: [], arguments: [] }]
		] as const)('rust: both builds refuse a construction that gives %s, naming fields and arguments', async (_, lists) => {
			const { engine, builds } = await constructIn(nodeStorage);
			using __ = engine;
			const refusals = builds({ $path: path, type: 'S', ...lists } as PortableStructure).map((build) => {
				expect(build).toThrow(/\bfields\b[^]*\barguments\b|\barguments\b[^]*\bfields\b/);
				try {
					build();
				} catch (error) {
					return (error as Error).message;
				}
				return undefined;
			});
			expect(refusals[1]).toBe(refusals[0]);
		});
	});

	it("python: a class pattern reads pattern.expression.call.construct, its positional patterns as arguments and its keyword patterns as fields, and builds back", async () => {
		using engine = await createEngine(await languageByName('python'), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const structure = [...structuresIn(runtime.read(engine.parse('match p:\n    case C(1, x=2):\n        pass\n')))].find((candidate) => candidate.$path === path)! as PortableStructure & {
			readonly arguments: readonly { readonly $path: string }[];
			readonly fields: readonly { readonly $path: string }[];
		};
		expect(structure.arguments.map((argument) => argument.$path)).toEqual(['literal.number.integer']);
		expect(structure.fields.map((field) => field.$path)).toEqual(['pattern.element.struct.field']);
		expect(engine.render(runtime.build(structure) as never).toString()).toBe('C(1, x=2)');
	});
});

describe('try, catch, finally, with and a python case hold statements', () => {
	it.each([
		['python', 'try:\n    a\nfinally:\n    b\n', 'statement.try', 1, 'try:\n    a\nfinally:\n    b\n', true],
		['python', 'try: a\nfinally: b\n', 'statement.try', 1, 'try:\n    a\nfinally:\n    b\n', true],
		['python', 'try:\n    a\nexcept E as e: b\n', 'clause.catch', 1, 'except E as e:\n    b\n', false],
		['python', 'with x as y:\n    a\n', 'statement.resource', 1, 'with x as y:\n    a\n', false],
		['python', 'with x: a\n', 'statement.resource', 1, 'with x:\n    a\n', false],
		['python', 'with x:\n', 'statement.resource', 0, 'with x:\n', false],
		['python', 'match x:\n    case 1:\n        a\n', 'clause.case.match', 1, 'case 1:\n    a\n', true],
		['python', 'match x:\n    case 1: a\n', 'clause.case.match', 1, 'case 1:\n    a\n', true],
		['typescript', 'try { a(); b(); } finally {}\n', 'statement.try', 2, 'try {\n  a();\n  b();\n} finally {}', false],
		['typescript', 'try {} catch {} finally {}\n', 'statement.try', 0, 'try {} catch {} finally {}', false],
		['typescript', 'try { a(); } catch (e) { b(); }\n', 'clause.catch', 1, 'catch (e) {\n  b();\n}', false],
		['typescript', 'try {} catch {}\n', 'clause.catch', 0, 'catch {}', false]
	] as const)('%s: %j reads %s with its statements and builds them back', async (grammar, source, path, count, text, generates) => {
		const structure = (await readAt(grammar, source, path)) as PortableStructure & { readonly statements: readonly unknown[] };
		expect(structure).not.toHaveProperty('body');
		expect(structure.statements).toHaveLength(count);
		using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		expect(engine.render(runtime.build(structure) as never).toString()).toBe(text);
		if (generates) {
			const generated = scopeBuilders(engine, (await generatedBuild(grammar)) as object);
			expect(engine.render((functionAt(generated, path) as PathFunction)(structure) as never).toString()).toBe(text);
		}
	});

	it("rust: a match arm keeps its expression in body and holds no statements", async () => {
		const arm = await readAt('rust', 'fn f() { match x { 1 => a, } }\n', 'clause.case.match');
		expect(arm).toHaveProperty('body');
		expect(arm).not.toHaveProperty('statements');
	});
});

const bothBuilds = async (grammar: (typeof GRAMMARS)[number], structure: PortableStructure): Promise<readonly [interpreted: string, generated: string]> => {
	using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
	const runtime = await portableRuntime(engine);
	const generated = scopeBuilders(engine, (await generatedBuild(grammar)) as object);
	return [engine.render(runtime.build(structure) as never).toString(), engine.render((functionAt(generated, structure.$path) as PathFunction)(structure) as never).toString()];
};

const readAt = async (grammar: (typeof GRAMMARS)[number], source: string, path: string): Promise<PortableStructure> => {
	using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
	const runtime = await portableRuntime(engine);
	return [...structuresIn(runtime.read(engine.parse(source)))].find((candidate) => candidate.$path === path)!;
};

describe('a path whose arms no test tells apart', () => {
	it.each([
		['python', 'a, b\n', 'expression.collection.tuple.bare', 'a, b'],
		['python', 'a, b,\n', 'expression.collection.tuple.bare', 'a, b,'],
		['typescript', 'f<T>;\n', 'expression.instantiation', 'f<T>']
	] as const)('%s: %j builds at the root through the one arm more than one seat takes, in both builds', async (grammar, source, path, rendered) => {
		expect(await bothBuilds(grammar, await readAt(grammar, source, path))).toEqual([rendered, rendered]);
	});

	it('typescript: a string text builds at the root through the template text two seats take', async () => {
		expect(await bothBuilds('typescript', { $path: 'literal.string.text', $value: 'ab' })).toEqual(['ab', 'ab']);
	});

	it('python: *x has no root build, since more than one seat takes each of its forms', async () => {
		using engine = await createEngine(await languageByName('python'), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const rest = [...structuresIn(runtime.read(engine.parse('a, *x = z\n')))].find((candidate) => candidate.$path === 'pattern.element.spread')!;
		expect(() => runtime.build(rest)).toThrow('portable build: pattern.element.spread has no root build in python');
		expect(typeof functionAt(scopeBuilders(engine, (await generatedBuild('python')) as object), 'pattern.element.spread')).not.toBe('function');
	});
});

describe('a fixed-text arm builds as its kind id', () => {
	it.each([
		['python', { $path: 'statement.break' }, 'break'],
		['python', { $path: 'statement.empty' }, 'pass'],
		['rust', { $path: 'type.primitive.string' }, 'str'],
		['rust', { $path: 'identifier.receiver' }, 'self'],
		['typescript', { $path: 'statement.empty' }, ';'],
		['typescript', { $path: 'identifier.super' }, 'super'],
		['typescript', { $path: 'identifier.receiver' }, 'this'],
		['typescript', { $path: 'clause.case.label.default' }, 'default'],
		['typescript', { $path: 'type.primitive.string' }, 'string']
	] as const)('%s: %j builds at the root in both builds', async (grammar, structure, rendered) => {
		expect(await bothBuilds(grammar, structure)).toEqual([rendered, rendered]);
	});

	it.each([
		[{ $path: 'clause.export.specifier', name: { $path: 'identifier', $value: 'x' } }, 'x'],
		[{ $path: 'clause.export.specifier', name: { $path: 'identifier', $value: 'default' } }, 'default'],
		[{ $path: 'clause.export.specifier', name: 'x', alias: { $path: 'identifier', $value: 'y' } }, 'x as y'],
		[{ $path: 'clause.export.namespace', name: { $path: 'identifier', $value: 'x' } }, '* as x']
	] as const)('typescript: %j builds where a fixed-text arm shares its path, in both builds', async (structure, rendered) => {
		expect(await bothBuilds('typescript', structure)).toEqual([rendered, rendered]);
	});

	it.each([
		['rust', 'type.primitive', 'u8'],
		['rust', 'type.primitive', 'i128'],
		['rust', 'type.primitive.integral.int128', 'u128'],
		['rust', 'type.primitive.integral.size', 'isize'],
		['typescript', 'type.primitive', 'number'],
		['typescript', 'expression.meta', 'import.meta'],
		['typescript', 'expression.meta', 'new.target'],
		['typescript', 'modifier.visibility', 'private'],
		['java', 'type.primitive.integral', 'long'],
		['java', 'type.primitive.floating', 'float']
	] as const)('%s: %s picks its arm by the text %j, the interpreter from $value and the generated root from its text input', async (grammar, path, text) => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild(grammar)) as object);
		const root = functionAt(generated, path) as (input: string) => unknown;
		expect([engine.render(runtime.build({ $path: path, $value: text }) as never).toString(), engine.render(root(text) as never).toString()]).toEqual([text, text]);
	});

	it.each([
		['rust', 'type.primitive'],
		['typescript', 'expression.meta'],
		['typescript', 'modifier.visibility'],
		['java', 'type.primitive.integral']
	] as const)('%s: %s picks its last arm by its text too, so a structure that states none of its texts is refused in both builds', async (grammar, path) => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const root = functionAt(scopeBuilders(engine, (await generatedBuild(grammar)) as object), path) as PathFunction;
		const outcome = (run: () => unknown): string => textOrRefused((node) => engine.render(node), run);
		expect([outcome(() => runtime.build({ $path: path })), outcome(() => root({ $path: path }))]).toEqual(['refused', 'refused']);
	});

	it.each([
		['python', 'statement.break', 'break'],
		['python', 'statement.continue', 'continue'],
		['python', 'clause.import.wildcard', '*'],
		['typescript', 'clause.case.label.default', 'default'],
		['typescript', 'modifier.visibility.private', 'private'],
		['typescript', 'modifier.visibility.protected', 'protected'],
		['typescript', 'modifier.visibility.public', 'public']
	] as const)('%s: %s takes the text %j its read gives at the root, and builds what both builds make of its structure', async (grammar, path, text) => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
		const generated = scopeBuilders(engine, (await generatedBuild(grammar)) as object);
		const root = functionAt(generated, path) as (input: string) => unknown;
		expect([engine.render(root(text) as never).toString(), ...(await bothBuilds(grammar, { $path: path }))]).toEqual([text, text, text]);
	});
});

describe('a path the generated build leaves out', () => {
	const reported = (grammar: string): readonly string[] =>
		(JSON.parse(readFileSync(new URL(`../../../${grammar}/.sittir/grammar-diagnostics.json`, import.meta.url), 'utf8')) as readonly { readonly code: string; readonly message: string }[])
			.filter(({ code }) => code === 'portable-emit-unfit-slot' || code === 'emit-pinned-gap')
			.map(({ message }) => message);

	it.each(GRAMMARS)('is reported with its cause, and %s has none', (grammar) => {
		expect(reported(grammar)).toEqual([]);
	});

	it('is, with no report, one that builds only as the input of its holder', async () => {
		const unreported = await Promise.all(
			(['python', 'rust', 'typescript'] as const).map(async (grammar) => {
				const { build } = (await import(`../../../${grammar}/src/portable/table.ts`)) as { readonly build: { readonly paths: Readonly<Record<string, { readonly root: boolean; readonly arms: readonly { readonly holders?: unknown; readonly builder?: string; readonly seated?: string }[] }>> } };
				const generated = (await generatedBuild(grammar)) as object;
				return Object.entries(build.paths).flatMap(([path, { root, arms }]) =>
					root && arms.some((arm) => arm.holders === undefined) && typeof functionAt(generated, path) !== 'function' ? [[path, arms.every((arm) => arm.builder === undefined && arm.seated !== undefined)] as const] : []
				);
			})
		);
		expect(unreported.flat().filter(([, seated]) => !seated)).toEqual([]);
		expect(unreported.map((paths) => paths.length)).toEqual([11, 2, 0]);
	});
});

describe("a route's generated build places only what its read keeps", () => {
	it.each([['a bare text', 'x'], ['an expression', { $path: 'expression.call', function: 'f', arguments: [] }]] as const)(
		"python declaration.function refuses %s in its docstring, as the interpreter does",
		async (_, doc) => {
			using engine = await createEngine(await languageByName('python'), { api: 'strict' });
			const runtime = await portableRuntime(engine);
			const generated = scopeBuilders(engine, (await generatedBuild('python')) as object);
			const structure = { $path: 'declaration.function', name: 'f', parameters: [], doc, statements: [] } as unknown as PortableStructure;
			const run = functionAt(generated, 'declaration.function') as PathFunction;
			expect(outcomeOf(() => engine.render(run(structure) as never).toString())).toHaveProperty('error');
			expect(outcomeOf(() => engine.render(runtime.build(structure) as never).toString())).toHaveProperty('error');
		}
	);

	it('python statement.if refuses a block in the else seat its read keeps only an elif from, as the interpreter does', async () => {
		using engine = await createEngine(await languageByName('python'), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild('python')) as object);
		const run = functionAt(generated, 'statement.if') as PathFunction;
		const structure = (alternative: unknown) => ({ $path: 'statement.if', condition: 'a', statements: ['x'], alternative }) as unknown as PortableStructure;
		const block = structure([{ $path: 'statement.block', statements: ['y'] }]);
		expect(outcomeOf(() => engine.render(run(block) as never).toString())).toHaveProperty('error');
		expect(outcomeOf(() => engine.render(runtime.build(block) as never).toString())).toHaveProperty('error');
		expect(outcomeOf(() => engine.render(run(structure(['y'])) as never).toString())).toEqual({ text: 'if a:\n    x\nelse:\n    y\n' });
	});
});

describe('rust value blocks hold statements and a tail value', () => {
	it.each([
		['fn f() { unsafe { a; b } }\n', 'statement.block.unsafe', { statements: ['a'], trailingExpression: 'b' }, 'unsafe {\n    a;\n    b\n}'],
		['fn f() { unsafe { a; } }\n', 'statement.block.unsafe', { statements: ['a'] }, 'unsafe {\n    a;\n}'],
		['fn f() { unsafe { b } }\n', 'statement.block.unsafe', { statements: [], trailingExpression: 'b' }, 'unsafe {\n    b\n}'],
		['fn f() { unsafe {} }\n', 'statement.block.unsafe', { statements: [] }, 'unsafe {}'],
		['fn f() { async move { a; b } }\n', 'statement.block.async', { $modifiers: ['move'], statements: ['a'], trailingExpression: 'b' }, 'async move {\n    a;\n    b\n}'],
		['fn f() { const { 1 } }\n', 'statement.block.const', { statements: [], trailingExpression: { $path: 'literal.number.integer', $value: 1 } }, 'const {\n    1\n}']
	] as const)('%j reads its block into the value block and builds back through one block in both builds', async (source, path, slots, rendered) => {
		const structure = await readAt('rust', source, path);
		expect(structure).toEqual({ $path: path, ...slots });
		expect(await bothBuilds('rust', structure)).toEqual([rendered, rendered]);
	});

	it('builds an empty block when neither slot is stated, in both builds', async () => {
		expect(await bothBuilds('rust', { $path: 'statement.block.unsafe' })).toEqual(['unsafe {}', 'unsafe {}']);
	});
});

describe('an else whose statements are one if', () => {
	it.each([
		['typescript', 'if (a) {} else { if (d) {} }\n', 'if (a) {} else if (d) {}'],
		['typescript', 'if (a) {} else if (b) {} else {}\n', 'if (a) {} else if (b) {} else {}'],
		['typescript', 'if (a) {} else if (d) x();\n', 'if (a) {} else if (d) {\n  x();\n}'],
		['typescript', 'if (a) {} else { x(); }\n', 'if (a) {} else {\n  x();\n}'],
		['rust', 'fn f() { if c {} else { if d {} } }\n', 'if c {} else {\n    if d {}\n}'],
		['rust', 'fn f() { if c {} else if d {} else {} }\n', 'if c {} else if d {} else {}'],
		['rust', 'fn f() { if c {} else { if d {} 1 } }\n', 'if c {} else {\n    if d {}\n    1\n}']
	] as const)('%s: %j builds as %j in both builds, bare only where the else holds one if and nothing else', async (grammar, source, rendered) => {
		expect(await bothBuilds(grammar, await readAt(grammar, source, 'statement.if'))).toEqual([rendered, rendered]);
	});
});

describe('a spelled member of a list slot', () => {
	it('typescript: default reads as the one-item list its labels slot holds and builds back in both builds', async () => {
		const clause = await readAt('typescript', 'switch (x) { default: h(); }\n', 'clause.case.switch');
		expect(clause).toMatchObject({ labels: ['default'] });
		const [interpreted, generated] = await bothBuilds('typescript', clause);
		expect(interpreted).toBe(generated);
		expect(interpreted.replace(/\s+/g, ' ').trim()).toBe('default: h();');
	});
});

describe('a required list slot that holds one item', () => {
	it('typescript: a case given an empty labels list is refused in both builds, the interpreter naming the slot', async () => {
		const clause = await readAt('typescript', 'switch (x) { case 1: h(); }\n', 'clause.case.switch');
		expect(clause).toMatchObject({ labels: [{ $path: 'literal.number.integer' }] });
		const emptied = { ...clause, labels: [] } as PortableStructure;
		using engine = await createEngine(await languageByName('typescript'), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild('typescript')) as object);
		const render = (node: unknown): string => engine.render(node as never).toString();
		expect(() => render(runtime.build(emptied))).toThrow('portable build: clause.case.switch: labels requires at least one element');
		expect(() => render((functionAt(generated, 'clause.case.switch') as PathFunction)(emptied))).toThrow('no typescript form of clause.case.switch builds this structure (slots labels, statements)');
	});
});

describe('a list slot whose rule needs two items', () => {
	const LISTS = [
		['python', { $path: 'pattern.expression.binary.logical.or', patterns: ['_', '_'] }, 'patterns', '_ | _'],
		['python', { $path: 'type.expression.binary.logical.or', types: ['A', 'B'] }, 'types', 'A | B'],
		['python', { $path: 'expression.binary.comparison.chain', left: 'a', comparators: [{ $path: 'element.comparator.comparison.less', right: 'b' }, { $path: 'element.comparator.identity.is', right: 'c' }] }, 'comparators', 'a < b is c'],
		['rust', { $path: 'pattern.expression.binary.logical.or', patterns: ['a', 'b'] }, 'patterns', 'a | b']
	] as const;
	it.each((['object', 'arena'] as const).flatMap((nodeStorage) => LISTS.map((list) => [nodeStorage, ...list] as const)))('in %s storage, %s: $path builds two and refuses one, in a list or alone, in both builds', async (nodeStorage, grammar, structure, slot, rendered) => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict', nodeStorage });
		const runtime = await portableRuntime(engine);
		const generated = functionAt(scopeBuilders(engine, (await generatedBuild(grammar)) as object), structure.$path) as PathFunction;
		const render = (node: unknown): string => engine.render(node as never).toString();
		const items = (structure as unknown as Record<string, readonly unknown[]>)[slot]!;
		const given = (value: unknown) => ({ ...structure, [slot]: value }) as unknown as PortableStructure;
		expect([render(runtime.build(structure as never)), render(generated(structure as never))]).toEqual([rendered, rendered]);
		for (const lone of [items.slice(1), items[0]]) expect(() => runtime.build(given(lone))).toThrow(`portable build: ${structure.$path}: ${slot} requires at least two elements`);
		expect(() => generated(given(items.slice(1)))).toThrow(`${structure.$path}.${slot} requires at least two elements`);
		expect(() => generated(given(items[0]))).toThrow();
	});

	it.each(['or', 'and'] as const)('typescript: a %s type takes one, since its fold has a form for one item', async (operator) => {
		const [interpreted, generated] = await bothBuilds('typescript', { $path: `type.expression.binary.logical.${operator}`, types: ['B'] } as never);
		expect([interpreted, generated]).toEqual(Array.from({ length: 2 }, () => (operator === 'or' ? '| B' : '& B')));
	});
});

describe('a value whose container lies flat in its holder', () => {
	it.each([
		['fn f(#[a] self) {}', 'fn f(#[a] self) {}'],
		['fn f(#[a] self: T, x: U) {}', 'fn f(#[a] self: T, x: U) {}'],
		['fn f(&self) {}', 'fn f(&self) {}']
	])('rust: %s builds its receiver as a structure, as its node and as the node around it and its attribute', async (source, rendered) => {
		using engine = await createEngine(await languageByName('rust'), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const generated = functionAt(scopeBuilders(engine, (await generatedBuild('rust')) as object), 'declaration.function') as PathFunction;
		const structure = [...structuresIn(runtime.read(engine.parse(`${source}\n`) as never))].find((candidate) => candidate.$path === 'declaration.function')! as PortableStructure & { readonly receiver: PortableStructure };
		const text = (node: unknown): string => engine.render(node as never).toString();
		expect([text(runtime.build(structure)), text(generated(structure))]).toEqual([rendered, rendered]);
		const within = (node: unknown): readonly unknown[] => (typeof node === 'number' ? [] : [node, ...(engine as unknown as { query(item: unknown): { readonly $children: readonly unknown[] } }).query(node).$children.flatMap(within)]);
		const held = within(engine.parse(`${source}\n`)).filter((node) => /^(&|#\[a\] )?self\b/.test(text(node)));
		expect(held.length).toBeGreaterThan(0);
		const outcomes = held.map((receiver) => {
			const given = { ...structure, receiver } as unknown as PortableStructure;
			return [textOrRefused(text as never, () => runtime.build(given)), textOrRefused(text as never, () => generated(given))];
		});
		expect(outcomes.map(([, built]) => built)).toEqual(outcomes.map(([interpreted]) => interpreted));
		expect(outcomes.filter(([interpreted]) => interpreted === rendered).length).toBeGreaterThan(0);
	});
});

describe('slots held by two alternatives of one choice', () => {
	it('are never routed by one form of an arm', async () => {
		const { build } = (await import('../../../rust/src/portable/table.ts')) as { readonly build: { readonly paths: Readonly<Record<string, { readonly arms: readonly { readonly slots: readonly { readonly name: string }[]; readonly owners?: readonly (readonly number[])[] }[] }>> } };
		const [arm] = build.paths['attribute']!.arms;
		expect(arm!.owners!.map((owner) => owner.map((i) => arm!.slots[i]!.name))).toEqual([['path', 'value'], ['path', 'tokens']]);
	});

	it("rust: both builds build an attribute's value or its tokens, and refuse the two together", async () => {
		const { tokens } = (await readAt('rust', '#[derive(Debug)]\nstruct S;\n', 'attribute')) as unknown as { readonly tokens: unknown };
		const value = 'x';
		const attribute = (slots: object): PortableStructure => ({ $path: 'attribute', path: 'doc', ...slots }) as unknown as PortableStructure;
		expect(await bothBuilds('rust', attribute({ value }))).toEqual(['doc= x', 'doc= x']);
		expect(await bothBuilds('rust', attribute({ tokens }))).toEqual(['doc(Debug)', 'doc(Debug)']);
		using engine = await createEngine(await languageByName('rust'), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const generated = functionAt(scopeBuilders(engine, (await generatedBuild('rust')) as object), 'attribute') as PathFunction;
		expect(() => runtime.build(attribute({ value, tokens }))).toThrow('takes path, value, tokens together');
		expect(() => generated(attribute({ value, tokens }))).toThrow('no rust form of attribute builds this structure (slots path, value, tokens)');
	});
});

describe('the generated portable build, through a builder that takes options', () => {
	it.each([
		['typescript', 'break;\n', 'statement.break', 'break;'],
		['typescript', 'let x = 1;\n', 'declaration.variable.reassignable', 'let x = 1;'],
		['python', '"x"\n', 'literal.string', '"x"'],
		['python', '[x for x in a, b,]\n', 'clause.comprehension.for', 'for x in a, b,']
	] as const)('%s: %j builds as the interpreter does, its options from their preference or its modifiers', async (grammar, source, path, rendered) => {
		expect(await bothBuilds(grammar, await readAt(grammar, source, path))).toEqual([rendered, rendered]);
	});
});

describe('the generated portable build, through a preset that builds a leaf from its text', () => {
	it.each([
		['rust', 'fn f() { "x"; }\n', 'literal.string', '"x"'],
		['rust', 'fn f() { ""; }\n', 'literal.string', '""'],
		['rust', 'fn f() { "a\\x41\\u{41}b"; }\n', 'literal.string', '"a\\x41\\u{41}b"'],
		['rust', 'fn f() { b"x"; }\n', 'literal.string.bytes', 'b"x"'],
		['rust', 'fn f() { c"x"; }\n', 'literal.string.c', 'c"x"']
	] as const)('%s: %j builds as the interpreter does', async (grammar, source, path, rendered) => {
		expect(await bothBuilds(grammar, await readAt(grammar, source, path))).toEqual([rendered, rendered]);
	});
});

describe.each(STORAGES)('python: a negative number in an or-pattern, in %s storage', (nodeStorage) => {
	it.each([
		['3 | -3', '3 | -3'],
		['-3 | 3', '-3 | 3'],
		['-3.5 | 1', '-3.5 | 1'],
		['1 | -2 | 3', '1 | -2 | 3'],
		['(3 | -3)', '3 | -3'],
		['[3 | -3]', '3 | -3'],
		['A(x=3 | -3)', '3 | -3']
	] as const)('case %s: builds through the negative pattern builder and reads back the same, in both builds', async (pattern, rendered) => {
		using engine = await createEngine(await languageByName('python'), { api: 'strict', nodeStorage });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild('python')) as object);
		const structure = [...structuresIn(runtime.read(engine.parse(`match x:\n    case ${pattern}:\n        pass\n`)))].find((candidate) => candidate.$path === 'pattern.expression.binary.logical.or')!;
		for (const built of [runtime.build(structure), (functionAt(generated, 'pattern.expression.binary.logical.or') as PathFunction)(structure)]) {
			expect(engine.render(built as never).toString()).toBe(rendered);
			expect(runtime.read(built as never)).toEqual(structure);
		}
	});
});

describe.each(STORAGES)('rust: a range pattern read through either claim of its path, in %s storage', (nodeStorage) => {
	it.each(['d..', '1..', 'd..e', '1..2', '..d', 'd..=e', '..=d', 'd...e'])('%s builds back as it reads', async (pattern) => {
		using engine = await createEngine(await languageByName('rust'), { api: 'strict', nodeStorage });
		const runtime = await portableRuntime(engine);
		const structure = [...structuresIn(runtime.read(engine.parse(`fn f() { match x { ${pattern} => a, } }\n`)))].find((candidate) => candidate.$path.startsWith('pattern.expression.range'))!;
		const built = runtime.build(structure);
		expect(engine.render(built as never).toString()).toBe(pattern);
		expect(runtime.read(built as never)).toEqual(structure);
	});

	it.each([
		['d..', { start: 'd' }],
		['..d', { end: 'd' }],
		['d..e', { start: 'd', end: 'e' }],
		['d..=e', { start: 'd', end: 'e' }],
		['..=d', { end: 'd' }],
		['d...e', { start: 'd', end: 'e' }]
	] as const)('%s reads its bounds as start and end', async (pattern, bounds) => {
		using engine = await createEngine(await languageByName('rust'), { api: 'strict', nodeStorage });
		const runtime = await portableRuntime(engine);
		const { $path: path, ...slots } = [...structuresIn(runtime.read(engine.parse(`fn f() { match x { ${pattern} => a, } }\n`)))].find((candidate) => candidate.$path.startsWith('pattern.expression.range'))!;
		expect(path).toMatch(/^pattern\.expression\.range\./);
		expect(slots).toEqual(bounds);
	});
});

describe.each(STORAGES)('rust: an enum variant whose path names its body, in %s storage', (nodeStorage) => {
	const ENUM_MEMBER = 'declaration.member.enum_member';
	it.each([
		['pub A', 'public', { name: 'A' }, 'pub A,'],
		['pub(crate) A', 'public.internal', { name: 'A' }, 'pub(crate) A,'],
		['crate A', 'public.internal', { name: 'A' }, 'pub(crate) A,'],
		['pub(self) A', 'private', { name: 'A' }, 'pub(self) A,'],
		['pub(super) A', 'public.parent', { name: 'A' }, 'pub(super) A,'],
		['pub A = 1', 'public', { name: 'A', value: { $path: 'literal.number.integer', $value: 1 } }, 'pub A = 1,'],
		['pub A()', 'tuple.public', { name: 'A', fields: [] }, 'pub A(),'],
		['pub A {}', 'struct.public', { name: 'A', fields: [] }, 'pub A {},'],
		['pub(crate) A()', 'tuple.public.internal', { name: 'A', fields: [] }, 'pub(crate) A(),'],
		['pub(self) A {}', 'struct.private', { name: 'A', fields: [] }, 'pub(self) A {},']
	] as const)('%s reads only what its path holds and builds back', async (variant, path, slots, rendered) => {
		using engine = await createEngine(await languageByName('rust'), { api: 'strict', nodeStorage });
		const runtime = await portableRuntime(engine);
		const read = runtime.read(engine.parse(`enum E { ${variant} }\n`));
		expect([...structuresIn(read)].find((candidate) => candidate.$path.startsWith(ENUM_MEMBER))).toEqual({ $path: `${ENUM_MEMBER}.${path}`, ...slots });
		expect(engine.render(runtime.build(read as PortableStructure) as never).toString().replace(/\s+/g, ' ').trim()).toBe(`enum E { ${rendered} }`);
	});

	it.each(['pub(in a) A', 'pub(in a) A()', 'pub(in a) A {}'])('%s builds back with its scope', async (variant) => {
		using engine = await createEngine(await languageByName('rust'), { api: 'strict', nodeStorage });
		const runtime = await portableRuntime(engine);
		const read = runtime.read(engine.parse(`enum E { ${variant} }\n`));
		expect(engine.render(runtime.build(read as PortableStructure) as never).toString().replace(/\s+/g, ' ').trim()).toBe(`enum E { ${variant}, }`);
	});

	it.each(['public', 'private', 'public.internal', 'public.parent'])('%s refuses a body in its input, as the plain path does', async (path) => {
		using engine = await createEngine(await languageByName('rust'), { api: 'strict', nodeStorage });
		const runtime = await portableRuntime(engine);
		const field = { $path: 'declaration.member.field', name: 'x', type: 'u8' };
		expect(() => runtime.build({ $path: `${ENUM_MEMBER}.${path}`, name: 'A', fields: [field] } as never)).toThrow('enum_variant has no slot fields');
	});
});

describe.each(GRAMMARS)('the generated portable build of %s', (grammar) => {
	it.each(STORAGES)('builds every corpus structure as the interpreter does, in %s storage', async (nodeStorage) => {
		const language = await languageByName(grammar);
		using engine = await createEngine(language, { api: 'strict', nodeStorage });
		const runtime = await portableRuntime(engine);
		const portableBuild = (await generatedBuild(grammar)) as object;
		const generated = scopeBuilders(engine, portableBuild);
		const functionOf = (path: string) => functionAt(generated, path) as PathFunction | undefined;
		const render = (node: unknown): string => engine.render(node as never).toString();
		const differences: string[] = [];
		const rows: string[] = [];
		for (const { name, source } of loadCorpusEntries(grammar)) {
			const root = engine.parse(source);
			for (const structure of structuresIn(runtime.read(root))) {
				const path = structure.$path;
				const run = functionOf(path);
				const interpreted = outcomeOf(() => render(runtime.build(structure)));
				const built: Outcome = typeof run === 'function' ? outcomeOf(() => render(run(structure))) : { error: `${path}: ${path} is not generated` };
				if ('text' in interpreted && 'text' in built && interpreted.text === built.text) continue;
				if ('error' in interpreted && 'error' in built) continue;
				if ('error' in interpreted && interpreted.error.includes(INTERPRETER_REFUSES[grammar]?.[path] ?? '\0')) rows.push(`${name}: ${path}`);
				else differences.push(`${name}: ${path}: interpreter ${JSON.stringify(interpreted)}, generated ${JSON.stringify(built)}`);
			}
		}
		expect(differences.slice(0, 20)).toEqual([]);
		expect(differences.length).toBe(0);
	}, 600_000);
});

const UNSEEN_SOURCES: Readonly<Record<(typeof GRAMMARS)[number], readonly string[]>> = {
	python: ['match x:\n    case {-1: a}:\n        pass\n', 'match x:\n    case A(k=-1):\n        pass\n', 'class A:\n    @cache\n    @property\n    def x(self):\n        pass\n    @x.setter\n    def x(self, v):\n        pass\n    @staticmethod\n    def y():\n        pass\n    @classmethod\n    def z(cls):\n        pass\n', 'try:\n    pass\nexcept (a, b) as e:\n    pass\nexcept c:\n    pass\nexcept:\n    pass\n', 'try:\n    pass\nexcept* a:\n    pass\n', 'from a import *\n', 'print(a, end="")\nprint a,\n'],
	rust: ['type A<T> where T: B = C where T: D;\n', 'trait I { type A<T>: B + C where T: D; }\n', 'fn f(x: impl I<A: B, C = D, E>) {}\n', 'impl !Send for A {}\nunsafe impl<T> Send for A<T> {}\n', '#[doc = "a"]\n#[derive(Debug)]\n#[test]\nfn f() {}\n', '// a\nfn f() {}\n', 'fn f() { match x { 1 => a, 2 => { b } 3 => c } }\n', 'fn f() { let v = vec![1, 2]; m! { a => (b); } }\n'],
	typescript: ['a?.b;\na?.[0];\na?.(1);\na?.b.c;\n', 'const f = (x) => x;\nconst g = x => x;\nconst h = (x, y = 1, ...z) => { return x; };\nconst i = () => 1;\n', "export * from 'a';\nexport * as b from 'a';\nexport { c, d as e } from 'a';\nexport default f;\nexport { g };\n", "import 'a';\nimport b from 'a';\nimport * as c from 'a';\nimport d, { e, type f as g } from 'a';\nimport h = require('a');\n", 'try { a; } catch { b; } finally { c; }\ntry { a; } catch (e) { b; }\n', 'let a!: string, b?: number;\n']
};

describe.each(GRAMMARS)('the generated portable build of %s, on a source no corpus entry holds', (grammar) => {
	it.each(UNSEEN_SOURCES[grammar].flatMap((source) => STORAGES.map((nodeStorage) => [source, nodeStorage] as const)))('builds %j whole as the interpreter does, in %s storage', async (source, nodeStorage) => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict', nodeStorage });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild(grammar)) as object);
		const file = runtime.read(engine.parse(source)) as PortableStructure;
		const built = (functionAt(generated, 'file') as PathFunction)(file);
		expect(engine.render(built as never).toString()).toBe(engine.render(runtime.build(file) as never).toString());
	});
});

type LiteralTable = { readonly build: { readonly paths: Readonly<Record<string, { readonly root: boolean; readonly arms: readonly { readonly literal?: object }[] }>> } };

describe.each(GRAMMARS)('the generated portable build of %s, on a literal path', (grammar) => {
	it.each(STORAGES)('builds every path whose arms are literal tokens through its own function as the interpreter does, in %s storage', async (nodeStorage) => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict', nodeStorage });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild(grammar)) as object);
		const { build: table } = (await import(`../../../${grammar}/src/portable/table.ts`)) as LiteralTable;
		const outcome = (run: () => unknown): string => textOrRefused((node) => engine.render(node), run);
		const literalPaths = Object.entries(table.paths).filter(([, row]) => row.root && row.arms.length > 0 && row.arms.every((arm) => arm.literal !== undefined)).map(([path]) => path);
		expect(literalPaths.length).toBeGreaterThan(0);
		const structures = literalPaths.flatMap((path): PortableStructure[] => [{ $path: path }, { $path: path, $value: true }, { $path: path, $value: false }]);
		const built = structures.map((structure) => {
			const run = functionAt(generated, structure.$path);
			return [structure, typeof run === 'function' ? outcome(() => (run as PathFunction)(structure)) : 'not generated'];
		});
		expect(built).toEqual(structures.map((structure) => [structure, outcome(() => runtime.build(structure))]));
	});
});

type TakerTable = {
	readonly build: {
		readonly paths: Readonly<
			Record<string, { readonly arms: readonly { readonly literal?: { readonly value?: boolean }; readonly slots: readonly { readonly takers?: Readonly<Record<string, string>> }[] }[] }>
		>;
	};
};

describe.each(GRAMMARS)("the build table of %s, on a slot's boolean takers", (grammar) => {
	it('names for true and for false a path whose every arm is a literal arm that reads that value, never one that picks between the two', async () => {
		const { build: table } = (await import(`../../../${grammar}/src/portable/table.ts`)) as TakerTable;
		const takers = new Set(Object.values(table.paths).flatMap((row) => row.arms.flatMap((arm) => arm.slots.flatMap((slot) => (['true', 'false'] as const).flatMap((value) => (slot.takers?.[value] === undefined ? [] : [`${value} ${slot.takers[value]}`]))))));
		expect(takers.size).toBeGreaterThan(0);
		const misread = [...takers].filter((taker) => {
			const [value, path] = taker.split(' ') as [string, string];
			return !table.paths[path]!.arms.every((arm) => String(arm.literal?.value) === value);
		});
		expect(misread).toEqual([]);
	});
});

describe.each(GRAMMARS)('the portable builds of %s, given a bare boolean', (grammar) => {
	it.each(STORAGES)('build it through the slot\'s boolean path as its structure builds, and refuse it where the slot holds no boolean path, in %s storage', async (nodeStorage) => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict', nodeStorage });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild(grammar)) as object);
		const outcome = (run: () => unknown): string => textOrRefused((node) => engine.render(node), run);
		const run = functionAt(generated, 'statement.return') as PathFunction;
		for (const value of [true, false]) {
			const structure = (runtime.read(engine.parse(grammar === 'rust' ? `fn f() { return ${value}; }` : `return ${grammar === 'python' ? (value ? 'True' : 'False') : value}${grammar === 'typescript' ? ';' : ''}`)) as { readonly statements: readonly PortableStructure[] }).statements;
			const read = (grammar === 'rust' ? (structure[0] as unknown as { readonly statements: readonly PortableStructure[] }).statements[0] : structure[0])!;
			const bare = { $path: 'statement.return', expression: value };
			const text = outcome(() => run(read));
			expect(text).not.toBe('refused');
			expect([outcome(() => run(bare)), outcome(() => runtime.build(bare))]).toEqual([text, text]);
		}
		const named = { $path: 'declaration.function', name: true, parameters: [], statements: [] };
		const declare = functionAt(generated, named.$path) as PathFunction | undefined;
		expect([declare === undefined ? 'refused' : outcome(() => declare(named)), outcome(() => runtime.build(named))]).toEqual(['refused', 'refused']);
	});
});

type TextSeatTable = { readonly build: { readonly paths: Readonly<Record<string, { readonly root: boolean; readonly arms: readonly { readonly slots: readonly PortableSlotRoute[] }[] }>> } };

const BARE_TEXT = 'zq';

function* heldStructures(value: unknown): Generator<PortableStructure> {
	if (Array.isArray(value)) for (const item of value) yield* heldStructures(item);
	else if (isStructure(value)) yield value;
}

describe.each(GRAMMARS)('the portable builds of %s, given a bare text in a slot no leaf or text seat takes', (grammar) => {
	it.each(STORAGES)('build it alike or refuse it alike, in %s storage', async (nodeStorage) => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict', nodeStorage });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild(grammar)) as object);
		const { build: table } = (await import(`../../../${grammar}/src/portable/table.ts`)) as TextSeatTable;
		const render = engine.render.bind(engine) as (node: never) => { toString(): string };
		const textless = (path: string): readonly string[] => [
			...new Set((table.paths[path]?.arms ?? []).flatMap((arm) => arm.slots.filter((slot) => slot.seats.every((seat) => seat.leaf === undefined && seat.text !== true)).map((slot) => slot.name)))
		];
		const alike = new WeakMap<PortableStructure, boolean>();
		const buildsAlike = (root: PortableStructure, run: PathFunction): boolean => {
			if (!alike.has(root)) {
				const interpreted = textOrRefused(render, () => runtime.build(root));
				alike.set(root, interpreted !== 'refused' && interpreted === textOrRefused(render, () => run(root)));
			}
			return alike.get(root)!;
		};
		const tried = new Set<string>();
		const differences: string[] = [];
		const visit = (name: string, structure: PortableStructure, holder: PortableStructure | undefined): void => {
			const root = table.paths[structure.$path]?.root === true ? structure : holder;
			const run = root === undefined ? undefined : (functionAt(generated, root.$path) as PathFunction | undefined);
			for (const slot of textless(structure.$path)) {
				const key = `${structure.$path}.${slot}`;
				if (tried.has(key) || root === undefined || run === undefined || !buildsAlike(root, run)) continue;
				tried.add(key);
				const held = structure as unknown as Record<string, unknown>;
				const original = held[slot];
				held[slot] = Array.isArray(original) ? [BARE_TEXT] : BARE_TEXT;
				const interpreted = textOrRefused(render, () => runtime.build(root));
				const built = textOrRefused(render, () => run(root));
				held[slot] = original;
				if (interpreted !== built) differences.push(`${name}: ${key}: interpreter ${JSON.stringify(interpreted)}, generated ${JSON.stringify(built)}`);
			}
			for (const [key, member] of Object.entries(structure)) if (!key.startsWith('$')) for (const inner of heldStructures(member)) visit(name, inner, root);
		};
		for (const { name, source } of loadCorpusEntries(grammar)) for (const structure of heldStructures(runtime.read(engine.parse(source)))) visit(name, structure, undefined);
		expect(tried.size).toBeGreaterThan(0);
		expect(differences).toEqual([]);
	}, 600_000);
});

describe.each(STORAGES)('python: a literal token in a slot, in %s storage', (nodeStorage) => {
	it('builds return True and return None through the generated slot function', async () => {
		using engine = await createEngine(await languageByName('python'), { api: 'strict', nodeStorage });
		const generated = scopeBuilders(engine, (await generatedBuild('python')) as object);
		const render = (node: unknown): string => engine.render(node as never).toString();
		const run = functionAt(generated, 'statement.return') as PathFunction;
		expect(render(run({ $path: 'statement.return', expression: { $path: 'literal.boolean.true' } }))).toBe('return True');
		expect(render(run({ $path: 'statement.return', expression: { $path: 'literal.null' } }))).toBe('return None');
	});
});

describe.each(STORAGES)("the generated portable build of python's getter, in %s storage", (nodeStorage) => {
	it('builds a getter read from @property over a lone self byte-equal through the root function, which writes the decorator and the self itself', async () => {
		using engine = await createEngine(await languageByName('python'), { api: 'strict', nodeStorage });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild('python')) as object);
		const render = (node: unknown): string => engine.render(node as never).toString();
		const read = (runtime.read(engine.parse('class A:\n    @property\n    def x(self):\n        return 1\n')) as { readonly statements: readonly { readonly members: readonly PortableStructure[] }[] }).statements[0]!.members[0]!;
		expect(read.$path).toBe('declaration.member.accessor.getter');
		expect('parameters' in read).toBe(false);
		expect(render((functionAt(generated, read.$path) as PathFunction)(read))).toBe('@property\ndef x(self):\n    return 1\n');
	});
});

describe("the generated portable build, on a slot's tails", () => {
	const TAILED = [
		['rust', 'clause.let', 'value', { $path: 'negation', argument: 'y' }, { $path: 'expression.unary.negation', argument: 'y' }],
		['rust', 'clause.let', 'value', { $path: 'arithmetic.add', left: 'a', right: 'b' }, { $path: 'expression.binary.arithmetic.add', left: 'a', right: 'b' }],
		['python', 'statement.return', 'expression', { $path: 'add', left: 'a', right: 'b' }, { $path: 'expression.binary.arithmetic.add', left: 'a', right: 'b' }]
	] as const;
	const OWNERS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
		'clause.let': { pattern: 'x' },
		'statement.return': {}
	};

	it.each(STORAGES)('builds each tail as its full path builds, in %s storage', async (nodeStorage) => {
		for (const [grammar, owner, slot, tailed, full] of TAILED) {
			using engine = await createEngine(await languageByName(grammar), { api: 'strict', nodeStorage });
			const runtime = await portableRuntime(engine);
			const run = functionAt(scopeBuilders(engine, (await generatedBuild(grammar)) as object), owner) as PathFunction;
			const render = (node: unknown): string => engine.render(node as never).toString();
			const structure = (value: object): PortableStructure => ({ $path: owner, ...OWNERS[owner], [slot]: value });
			expect(render(run(structure(tailed))), `${grammar} ${tailed.$path}`).toBe(render(runtime.build(structure(full))));
		}
	});

	it("refuses a suffix that is neither a path's tail nor its full path, and a root build of a tail", async () => {
		using engine = await createEngine(await languageByName('rust'), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild('rust')) as object);
		const bound = functionAt(generated, 'clause.let') as PathFunction;
		for (const $path of ['add', 'binary.arithmetic.add'])
			expect(() => bound({ $path: 'clause.let', pattern: 'x', value: { $path, left: 'a', right: 'b' } } as never), $path).toThrow(/clause\.let\.value/);
		expect(functionAt(generated, 'metavariable')).toBeUndefined();
		expect(() => runtime.build({ $path: 'metavariable', $value: 'y' } as never)).toThrow();
	});
});

type KindsTable = { readonly build: { readonly paths: Readonly<Record<string, { readonly arms: readonly { readonly kind: number; readonly when: readonly object[] }[] }>> } };

const KINDS_PICK_GRAMMARS = ['python', 'typescript'] as const;

const KINDS_PICKS: Readonly<Record<(typeof KINDS_PICK_GRAMMARS)[number], { readonly path: string; readonly sources: readonly string[]; readonly excluded?: (element: unknown) => PortableStructure }>> = {
	typescript: { path: 'expression.parenthesized', sources: ['(a, b);\n', '(a);\n'] },
	python: {
		path: 'pattern.expression.collection.tuple',
		sources: ['(a, b) = c\n', 'match p:\n    case (1, b):\n        pass\n'],
		excluded: (element) => ({ $path: 'declaration.variable', name: { $path: 'pattern.expression.collection.tuple', elements: [element, 'b'] }, value: 'c' })
	}
};

describe.each(KINDS_PICK_GRAMMARS)('the generated portable build of %s, on two arms that differ by the kinds a slot builds', (grammar) => {
	it("builds each through its own arm as the interpreter does, and refuses a path an arm's kinds test excludes where that arm is the only one", async () => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const portableBuild = (await generatedBuild(grammar)) as object;
		const { build: table } = (await import(`../../../${grammar}/src/portable/table.ts`)) as KindsTable;
		const generated = scopeBuilders(engine, portableBuild);
		const outcome = (run: () => unknown): string => textOrRefused((node) => engine.render(node), run);
		const { path, sources, excluded } = KINDS_PICKS[grammar];
		const tested = table.paths[path]!.arms.filter((arm) => arm.when.some((test) => 'kinds' in test)).map((arm) => arm.kind);
		const reads = sources.map((source) => (runtime.read(engine.parse(source)) as { readonly statements: readonly PortableStructure[] }).statements[0]!);
		const build = (read: PortableStructure) => (functionAt(generated, read.$path) as PathFunction)(read);
		for (const read of reads) expect(outcome(() => build(read))).toBe(outcome(() => runtime.build(read)));
		for (const read of reads) expect(outcome(() => build(read))).not.toBe('refused');
		const kinds = reads.filter((read) => read.$path === path).map((read) => (build(read) as { readonly $type: number }).$type);
		if (kinds.length > 0) expect(new Set(kinds)).toEqual(new Set(tested));
		if (excluded !== undefined) {
			const admitted = excluded('a');
			expect(outcome(() => build(admitted))).toBe(outcome(() => runtime.build(admitted)));
			expect(outcome(() => build(admitted))).not.toBe('refused');
			const read = excluded({ $path: 'literal.boolean.true' });
			expect(outcome(() => runtime.build(read))).toBe('refused');
			expect(outcome(() => build(read))).toBe('refused');
		}
	});
});

type Returning = { readonly statement: { readonly return: (input: { readonly $path: 'statement.return'; readonly expression: unknown }) => object } };

const pythonBuild = async (): Promise<Returning> => (await generatedBuild('python')) as Returning;

describe('the generated portable build, by the engine that scopes it', () => {
	it('builds arena records inside an arena engine, and object nodes unscoped', async () => {
		using engine = await createEngine(await languageByName('python'), { api: 'strict', nodeStorage: 'arena' });
		const portableBuild = await pythonBuild();
		const scoped = scopeBuilders(engine, portableBuild).statement.return({ $path: 'statement.return', expression: 'x' });
		expect(recordOf(scoped)).toBeTypeOf('number');
		expect(engine.render(scoped as never).toString()).toBe('return x');
		expect(recordOf(portableBuild.statement.return({ $path: 'statement.return', expression: 'x' }))).toBeUndefined();
	});

	it('refuses a slot the path admits that its arm has no route for, as the interpreter does', async () => {
		using engine = await createEngine(await languageByName('python'), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const portableBuild = (await generatedBuild('python')) as { readonly pattern: { readonly element: { readonly struct: { readonly field: PathFunction } } } };
		const field = scopeBuilders(engine, portableBuild).pattern.element.struct.field;
		const read = [...structuresIn(runtime.read(engine.parse('match p:\n    case Point(x=1):\n        pass\n')))].find((structure) => structure.$path === 'pattern.element.struct.field')!;
		const render = (node: unknown): string => engine.render(node as never).toString();
		expect(render(field(read))).toBe(render(runtime.build(read)));
		const stated = { ...read, type: 'Point' };
		expect(() => runtime.build(stated)).toThrow(/has no slot type/);
		expect(() => field(stated)).toThrow('pattern.element.struct.field has no slot type');
	});

	it('refuses a key no arm routes on a nested text item, as the interpreter does', async () => {
		using engine = await createEngine(await languageByName('typescript'), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const portableBuild = (await generatedBuild('typescript')) as { readonly literal: { readonly string: PathFunction } };
		const string = scopeBuilders(engine, portableBuild).literal.string;
		const render = (node: unknown): string => engine.render(node as never).toString();
		const fragment = (extra: object): PortableStructure => ({ $path: 'literal.string', elements: [{ $path: 'literal.string.text', $value: 'ab', ...extra }] });
		expect(render(string(fragment({})))).toBe(render(runtime.build(fragment({}))));
		expect(() => runtime.build(fragment({ unexpected: 'y' }))).toThrow(/has no slot unexpected/);
		expect(() => string(fragment({ unexpected: 'y' }))).toThrow('literal.string.text has no slot unexpected');
	});

	it('refuses an attributed type parameter, whose arm has no route for its attributes, as the interpreter does', async () => {
		using engine = await createEngine(await languageByName('rust'), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const portableBuild = (await generatedBuild('rust')) as { readonly declaration: { readonly type_parameter: PathFunction } };
		const parameter = scopeBuilders(engine, portableBuild).declaration.type_parameter;
		const [attributed, plain] = [...structuresIn(runtime.read(engine.parse('fn f<#[cfg(x)] T, U>() {}\n')))].filter((structure) => structure.$path === 'declaration.type_parameter');
		const render = (node: unknown): string => engine.render(node as never).toString();
		expect(render(parameter(plain!))).toBe(render(runtime.build(plain!)));
		expect(() => runtime.build(attributed!)).toThrow(/has no slot attributes/);
		expect(() => parameter(attributed!)).toThrow('declaration.type_parameter has no slot attributes');
	});

	it("builds a fact's spelling from its $at, and refuses what an untyped caller misstates there", async () => {
		using engine = await createEngine(await languageByName('python'), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const portableBuild = (await generatedBuild('python')) as { readonly declaration: { readonly member: { readonly accessor: { readonly getter: PathFunction } } } };
		const { getter } = scopeBuilders(engine, portableBuild).declaration.member.accessor;
		const render = (node: unknown): string => engine.render(node as never).toString();
		const read = [...structuresIn(runtime.read(engine.parse('class A:\n    @property\n    @override\n    def x(self) -> int:\n        pass\n')))].find((structure) => structure.$path === 'declaration.member.accessor.getter')!;
		expect(read.$at).toEqual({ getter: { index: 0, spelling: 'property' }, override: { index: 1, spelling: 'override' } });
		const at = (facts: object): PortableStructure => ({ ...read, $at: { ...read.$at, ...facts } });
		expect(render(getter(read))).toBe('@property\n@override\ndef x(self) -> int:\n    pass\n');
		expect(render(getter(at({ getter: { index: 1 }, override: { index: 0 } })))).toBe('@override\n@property\ndef x(self) -> int:\n    pass\n');
		expect(() => getter(at({ override: { index: 1, spelling: 'overrides' } }))).toThrow('declaration.member.accessor.getter.override has no spelling "overrides"');
		expect(() => getter(at({ getter: { index: 0, spelling: 'cached_property' } }))).toThrow('declaration.member.accessor.getter.getter has no spelling "cached_property"');
		expect(() => getter({ ...read, $modifiers: [] })).toThrow('declaration.member.accessor.getter: $at names override, which it does not set');
	});

	it('refuses a node another grammar built, naming both languages', async () => {
		using engine = await createEngine(await languageByName('python'), { api: 'strict' });
		using other = await createEngine(await languageByName('typescript'));
		const portableBuild = scopeBuilders(engine, await pythonBuild());
		expect(() => portableBuild.statement.return({ $path: 'statement.return', expression: other.build.identifier('x') })).toThrow(
			/^cannot build a python return_statement with a typescript node in its /
		);
	});
});

describe.each(GRAMMARS)('the portable builds of %s, given a $value its path takes none of', (grammar) => {
	it('refuse it in both builds', async () => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild(grammar)) as object);
		for (const path of ['literal.string', 'literal.null']) {
			const build = functionAt(generated, path) as PathFunction | undefined;
			if (build === undefined) continue;
			const structure = { $path: path, $value: 'a' };
			expect(() => runtime.build(structure)).toThrow('has no slot $value');
			expect(() => build(structure)).toThrow('has no slot $value');
			expect(() => build({ $path: path })).not.toThrow('$value');
		}
	});
});

describe.each(STORAGES)('typescript: a reserved word as a name, in %s storage', (nodeStorage) => {
	const forms: readonly (readonly [string, (word: string) => unknown])[] = [
		['text', (word) => word],
		['an identifier structure', (word) => ({ $path: 'identifier', $value: word })]
	];
	it.each(forms)('builds an enum member named default, stated as %s, in both builds', async (_form, stated) => {
		using engine = await createEngine(await languageByName('typescript'), { api: 'strict', nodeStorage });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild('typescript')) as object);
		const read = runtime.read(engine.parse('enum E { a }\n'));
		const changed = JSON.parse(JSON.stringify(read), (_key, member: unknown) => (member === 'a' ? stated('default') : member)) as PortableStructure;
		const text = engine.render(runtime.build(changed) as never).toString();
		expect(text).toContain('default');
		expect(engine.render((functionAt(generated, changed.$path) as PathFunction)(changed) as never).toString()).toBe(text);
	});
	const strictEngine = async () => createEngine(await languageByName('typescript'), { api: 'strict', nodeStorage });
	const reservedAt = async (engine: Awaited<ReturnType<typeof strictEngine>>, name: string, stated: (word: string) => unknown) => {
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild('typescript')) as object);
		const reserve = (value: unknown): unknown =>
			Array.isArray(value)
				? value.map(reserve)
				: isStructure(value)
					? Object.fromEntries(Object.entries(value).map(([key, member]) => [key, key.startsWith('$') ? member : member === name ? stated('default') : reserve(member)]))
					: value;
		const changed = reserve(runtime.read(engine.parse('let a: A.b;\n'))) as PortableStructure;
		return [() => engine.render(runtime.build(changed) as never).toString(), () => engine.render((functionAt(generated, changed.$path) as PathFunction)(changed) as never).toString()];
	};

	it.each(forms)('is refused as the qualifier of a type, stated as %s, in both builds', async (_form, stated) => {
		using engine = await strictEngine();
		for (const build of await reservedAt(engine, 'A', stated)) expect(build).toThrow("NestedTypeIdentifier.qualifier: 'default' is a reserved word");
	});

	it.each(forms)('builds as the name after the dot of a type, stated as %s, in both builds', async (_form, stated) => {
		const text = 'let a: A.default;\n';
		using engine = await strictEngine();
		for (const build of await reservedAt(engine, 'b', stated)) expect(build()).toBe(text);
		expect(engine.parse(text, { errors: 'throw' }).$render()).toBe(text);
	});
});

describe("python: a declaration whose slots' texts read it as another path", () => {
	const inClass = (member: Readonly<Record<string, unknown>>) => ({ $path: 'declaration.type.class', name: 'A', bases: [], members: [{ statements: ['pass'], ...member }] });
	const plain = (name: string, ...parameters: readonly string[]) => inClass({ $path: 'declaration.function', name, parameters });
	const cases: readonly (readonly [shown: string, structure: object, written: string])[] = [
		['a constant with a constant name', { $path: 'declaration.constant', name: 'FOO', value: 1 }, 'FOO = 1'],
		['a constant with a variable name', { $path: 'declaration.constant', name: 'x', value: 1 }, 'refused'],
		['a variable with a constant name', { $path: 'declaration.variable', name: 'FOO', value: 1 }, 'refused'],
		['a typed variable with a constant name', { $path: 'declaration.variable', name: { $path: 'identifier', $value: 'FOO' }, type: 'int' }, 'refused'],
		['a special method with a plain name', { $path: 'declaration.member.method.special', name: 'x', parameters: [], statements: ['pass'] }, 'refused'],
		['a function of a class with no receiver', plain('__x', 'a'), 'class A:\n    def __x(a):\n        pass\n'],
		['a function of a class with the receiver of a method', plain('x', 'self', 'a'), 'refused'],
		['a function of a class with the name of a special method', plain('__new__', 'cls'), 'refused'],
		['a function of a class with the name and receiver of a constructor', plain('__init__', 'self'), 'refused']
	];

	it.each(cases)('%s builds or is refused alike in both builds', async (_shown, structure, written) => {
		using engine = await createEngine(await languageByName('python'), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild('python')) as object);
		const given = structure as PortableStructure;
		expect(textOrRefused(engine.render, () => runtime.build(given))).toBe(written);
		expect(textOrRefused(engine.render, () => (functionAt(generated, given.$path) as PathFunction)(given))).toBe(written);
	});
});

describe.each(STORAGES)('python: a reserved word as a name, in %s storage', (nodeStorage) => {
	it.each(['text', 'an identifier structure'])('is refused by the slot it is stated in, as %s, in both builds', async (form) => {
		using engine = await createEngine(await languageByName('python'), { api: 'strict', nodeStorage });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild('python')) as object);
		const read = runtime.read(engine.parse('a = b.c\n'));
		const word = form === 'text' ? 'class' : { $path: 'identifier', $value: 'class' };
		const changed = JSON.parse(JSON.stringify(read), (_key, member: unknown) => (member === 'b' ? word : member)) as PortableStructure;
		expect(() => runtime.build(changed)).toThrow("Attribute.object: 'class' is a reserved word");
		expect(() => (functionAt(generated, changed.$path) as PathFunction)(changed)).toThrow("Attribute.object: 'class' is a reserved word");
	});
});

describe.each(STORAGES)("a slot's own keyword stated as a name, in %s storage", (nodeStorage) => {
	const cases: readonly (readonly ['rust' | 'typescript' | 'python', string, string, string])[] = [
		['rust', 'fn f() { zz(); }\n', 'self', 'self()'],
		['rust', 'fn f<T>() where zz: Clone {}\n', 'u8', 'u8: Clone'],
		['rust', 'fn f() { zz::b(); }\n', 'crate', 'crate::b()'],
		['rust', 'fn f(x: zz) {}\n', 'u8', 'x: u8'],
		['typescript', 'zz = 1;\n', 'undefined', 'undefined = 1'],
		['typescript', 'let x: typeof zz.b;\n', 'this', 'typeof this.b'],
		['python', 'match a:\n    case [*zz]:\n        pass\n', '_', '[*_]']
	];

	it.each(cases.flatMap(([grammar, source, word, written]) => [[grammar, source, word, written, 'text'] as const, [grammar, source, word, written, 'an identifier structure'] as const]))(
		'%s builds %s with %s as %s, stated as %s, in both builds',
		async (grammar, source, word, written, form) => {
			using engine = await createEngine(await languageByName(grammar), { api: 'strict', nodeStorage });
			const runtime = await portableRuntime(engine);
			const generated = scopeBuilders(engine, (await generatedBuild(grammar)) as object);
			const stated = form === 'text' ? word : { $path: 'identifier', $value: word };
			const swap = (value: unknown): unknown =>
				value === 'zz'
					? stated
					: Array.isArray(value)
						? value.map(swap)
						: isStructure(value)
							? value.$value === 'zz'
								? stated
								: Object.fromEntries(Object.entries(value).map(([key, member]) => [key, key.startsWith('$') ? member : swap(member)]))
							: value;
			const changed = swap(runtime.read(engine.parse(source))) as PortableStructure;
			expect(engine.render(runtime.build(changed) as never).toString()).toContain(written);
			expect(engine.render((functionAt(generated, changed.$path) as PathFunction)(changed) as never).toString()).toContain(written);
		}
	);
});

describe.each(STORAGES)('a word a build reads before it places it, in %s storage', (nodeStorage) => {
	const engineOf = async (grammar: 'python' | 'typescript') => createEngine(await languageByName(grammar), { api: 'strict', nodeStorage });
	const buildsOf = async (engine: Awaited<ReturnType<typeof engineOf>>, grammar: 'python' | 'typescript', source: string, word: unknown) => {
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild(grammar)) as object);
		const changed = JSON.parse(JSON.stringify(runtime.read(engine.parse(source))), (_key, member: unknown) => (member === 'zz' ? word : member)) as PortableStructure;
		return [() => runtime.build(changed), () => (functionAt(generated, changed.$path) as PathFunction)(changed)];
	};

	it('refuses a slot a keyword structure does not have, in both builds', async () => {
		using engine = await engineOf('typescript');
		for (const run of await buildsOf(engine, 'typescript', 'zz = 1;\n', { $path: 'identifier', $value: 'undefined', unexpected: 'y' })) expect(run).toThrow('unexpected');
	});

	it('names the slot a reserved lambda body is stated in, in both builds', async () => {
		using engine = await engineOf('python');
		for (const run of await buildsOf(engine, 'python', 'lambda: zz\n', 'class')) expect(run).toThrow("Lambda.body: 'class' is a reserved word");
	});
});

describe.each(['python', 'rust', 'typescript', 'java', 'go'] as const)('the portable builds of %s, given a boolean path with its own $value', (grammar) => {
	it('take it in both builds', async () => {
		using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
		const runtime = await portableRuntime(engine);
		const generated = scopeBuilders(engine, (await generatedBuild(grammar)) as object);
		for (const value of [true, false]) {
			const structure = { $path: `literal.boolean.${value}`, $value: value };
			const interpreted = engine.render(runtime.build(structure) as never).toString();
			const build = functionAt(generated, structure.$path) as PathFunction | undefined;
			if (build !== undefined) expect(engine.render(build(structure) as never).toString()).toBe(interpreted);
		}
	});
});
