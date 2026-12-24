import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { REPO_ROOT } from '@sittir/codegen/grammars';
import type { PortableBuildTable, PortableCondition, PortableRows, PortableSlotRoute, QueryPlan } from '@sittir/types';
import { bootstrapDir, isBootstrapped } from '../../codegen/src/bootstrap/bootstrap.ts';
import { emitThroughPin } from '../../codegen/src/emitters/pinned/__tests__/support.ts';
import { projectionInputOf } from '../../codegen/src/emitters/projection-input.ts';
import { classifierOf, factsOf, modifierHolders, modifierHolds, otherTested, portableTextOf, readSlots, slotsOf } from '../../common/src/portable/classify.ts';
import { portableReader } from '../../common/src/portable/read.ts';
import { conditionReads, isProbe, probeOf } from '../../common/tests/support/probed.ts';
import { slotSubjects } from '../../common/tests/support/slot-subjects.ts';
import { nodeAddressOf, treeOf } from '../../common/src/utils.ts';
import { languageByName } from '../src/languages.ts';

mkdirSync(join(REPO_ROOT, 'packages/tools/node_modules/.cache'), { recursive: true });
const dir = mkdtempSync(join(REPO_ROOT, 'packages/tools/node_modules/.cache/portable-projection-gaps-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const rowsOf = async (grammar: string): Promise<PortableRows> => ((await import(join(REPO_ROOT, 'packages', grammar, 'src/portable/index.ts'))) as { rows: PortableRows }).rows;
const tableOf = async (grammar: string): Promise<PortableBuildTable> => ((await import(join(REPO_ROOT, 'packages', grammar, 'src/portable/table.ts'))) as { build: PortableBuildTable }).build;
const inputFor = (grammar: string, change: (table: PortableBuildTable) => PortableBuildTable) =>
	projectionInputOf(grammar, join(REPO_ROOT, 'packages', grammar, 'src'), join(REPO_ROOT, 'packages', grammar, '.sittir'), join(REPO_ROOT, 'packages', grammar, 'src/wrap.ts'), change);

type Project = (value: unknown, carried?: (node: { $type: number }, carry: unknown) => void) => unknown;

const generated = async (grammar: string, name: string, change: (table: PortableBuildTable) => PortableBuildTable): Promise<Project> => {
	const { text, diagnostics } = emitThroughPin('src/portable/project.ts', await inputFor(grammar, change));
	expect(diagnostics).toEqual([]);
	const file = join(dir, `${name}.ts`);
	writeFileSync(file, text!);
	return ((await import(file)) as { project: Project }).project;
};

const interpreted = async (grammar: string, table: PortableBuildTable) => {
	const rows = await rowsOf(grammar);
	using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
	const kindName = (kind: number) => engine.trivia.kindName(kind);
	return portableReader({
		language: grammar,
		kindName,
		table,
		classify: classifierOf(rows),
		factsOf: (node, container) => factsOf(rows, node, container),
		modifierHolds: (value, flag) => modifierHolds(rows, value, flag),
		modifiersOf: (kind) => Object.keys(rows.modifiers[kind] ?? {}),
		textOf: (value) => portableTextOf(rows, value),
		slotsOf: (node) => slotsOf(rows, node),
		readSlots: (node, path, flags) => readSlots(rows, node, path, flags),
		otherTested: (node, path) => otherTested(rows, node, path),
		modifierHolders: (node, flags) => modifierHolders(rows, node, flags)
	});
};

const FOLD_PATH = 'expression.lambda';

const ownArmMissing = (table: PortableBuildTable): PortableBuildTable => {
	const row = table.paths[FOLD_PATH]!;
	const display = Number(Object.keys(table.folds!).find((kind) => row.arms.some((arm) => arm.kind === Number(kind)))!);
	return {
		...table,
		paths: {
			...table.paths,
			[FOLD_PATH]: {
				...row,
				arms: row.arms.map((arm) =>
					arm.kind === display ? { ...arm, slots: arm.slots.map((slot) => (slot.name === 'parameters' ? { ...slot, seats: slot.seats.filter((seat) => seat.within === undefined) } : slot)) } : arm
				)
			}
		}
	};
};

const BOUNDS_PATH = 'declaration.type.type_alias.associated';

const unchanged = (table: PortableBuildTable): PortableBuildTable => table;

const withoutListStamp = (table: PortableBuildTable): PortableBuildTable => {
	const unlisted = ({ list: _list, ...route }: PortableSlotRoute): PortableSlotRoute => route;
	const row = table.paths[BOUNDS_PATH]!;
	const arms = row.arms.map((arm) => ({ ...arm, slots: arm.slots.map((route) => (route.name === 'bounds' && route.steps[0]!.key === 'whereClause' ? unlisted(route) : route)) }));
	return { ...table, paths: { ...table.paths, [BOUNDS_PATH]: { ...row, arms } } };
};

const FUNCTION_PATH = 'declaration.function';

const withUnreadableFlags = (table: PortableBuildTable): PortableBuildTable => {
	const joined = withJoinedParameters(table);
	return { ...joined, paths: Object.fromEntries(Object.entries(joined.paths).map(([path, row]) => [path, { ...row, arms: row.arms.map((arm) => ({ ...arm, modifiers: {} })) }])) };
};

const withJoinedParameters = (table: PortableBuildTable): PortableBuildTable => {
	const row = table.paths[FUNCTION_PATH]!;
	const arms = row.arms.map((arm) => {
		const parameters = arm.slots.find((route) => route.name === 'parameters')!;
		const generics = arm.slots.find((route) => route.name === 'typeParameters')!;
		const beside: PortableSlotRoute = { ...generics, name: parameters.name };
		return { ...arm, slots: [...arm.slots, beside] };
	});
	return { ...table, paths: { ...table.paths, [FUNCTION_PATH]: { ...row, arms } } };
};

const codes = async (grammar: string, change: (table: PortableBuildTable) => PortableBuildTable): Promise<readonly string[]> =>
	emitThroughPin('src/portable/project.ts', await inputFor(grammar, change)).diagnostics.map((found) => found.code);

describe.skipIf(!isBootstrapped(bootstrapDir())).each(['object', 'arena'] as const)('a generated reader against the interpreter, on tables the corpora do not exercise, in %s storage', (storage) => {
	it("reads a node its own arm's seats miss through its fold's other arm, as the interpreter does", async () => {
		const table = ownArmMissing(await tableOf('python'));
		const project = await generated('python', 'fold', ownArmMissing);
		const read = await interpreted('python', table);
		using engine = await createEngine(await languageByName('python'), { api: 'strict', nodeStorage: storage });
		const root = engine.parse('f = lambda a: a\n');
		const want = read(root);
		const lambdaOf = (file: unknown): unknown => (file as { statements: readonly { value: unknown }[] }).statements[0]!.value;
		expect(lambdaOf(project(root))).toEqual(lambdaOf(want));
		expect(isDeepStrictEqual(lambdaOf(want), lambdaOf(await (await interpreted('python', await tableOf('python')))(root)))).toBe(true);
	});

	it('throws, as the interpreter does, for a verbatim node of a kind that lists no scanned slot', async () => {
		const table = await tableOf('python');
		const input = await inputFor('python', (held) => held);
		const kind = input.arms.find((arm) => input.tokens[arm.kind] === undefined)!.kind;
		const node = { $type: kind, $verbatim: 'text' };
		const read = await interpreted('python', table);
		const project = await generated('python', 'opaque', (held) => held);
		let want = '';
		try {
			read(node);
		} catch (error) {
			want = (error as Error).message;
		}
		expect(want).toContain('reads verbatim');
		expect(() => project(node)).toThrow(want);
	});

	const agrees = async (name: string, change: (table: PortableBuildTable) => PortableBuildTable, source: string) => {
		const project = await generated('rust', name, change);
		const read = await interpreted('rust', change(await tableOf('rust')));
		using engine = await createEngine(await languageByName('rust'), { api: 'strict', nodeStorage: storage });
		const root = engine.parse(source);
		const want = read(root);
		expect(project(root)).toEqual(want);
		return want;
	};

	it('reads two list routes of one name that can both hold items in item order, as the interpreter does', async () => {
		expect(await codes('rust', unchanged)).toEqual([]);
		const want = await agrees('joined', unchanged, 'trait T { type A: Clone + Send where Self: Sized; }\n');
		expect(JSON.stringify(want)).toContain('"bounds"');
	});

	it('joins routes whose lists come from repeated seats, not a list stamp, as the interpreter does', async () => {
		const want = await agrees('joined-seats', withoutListStamp, 'trait T { type A: Clone + Send where Self: Sized; }\n');
		expect(JSON.stringify(want)).toContain('"Clone"');
		await agrees('joined-seats-none', withoutListStamp, 'trait T { type A; }\n');
	});

	it('reads a single contributing route of a joined name with its own seats and mode, as the interpreter does', async () => {
		const textOnInline = (table: PortableBuildTable): PortableBuildTable => {
			const row = table.paths[BOUNDS_PATH]!;
			return { ...table, paths: { ...table.paths, [BOUNDS_PATH]: { ...row, arms: row.arms.map((arm) => ({ ...arm, slots: arm.slots.map((route) => (route.name === 'bounds' && route.steps.length === 1 ? { ...route, seats: route.seats.map((seat) => ({ ...seat, text: true })) } : route)) })) } } };
		};
		await agrees('joined-mode', textOnInline, 'trait T { type A: Clone + Send; }\n');
	});

	it('removes the anchored first item beside a joined name, as the interpreter does', async () => {
		const project = await generated('python', 'joined-anchored', withJoinedParameters);
		const read = await interpreted('python', withJoinedParameters(await tableOf('python')));
		using engine = await createEngine(await languageByName('python'), { api: 'strict', nodeStorage: storage });
		const root = engine.parse('def f[T](a):\n    """doc"""\n    return a\n');
		const want = read(root);
		expect(JSON.stringify(want)).toContain('"doc"');
		expect(JSON.stringify(want)).toContain('"T"');
		expect(project(root)).toEqual(want);
	});

	it('reports the same carried nodes as the interpreter for a joined arm kept whole by an unreadable modifier', async () => {
		const reported = async (byProject: boolean) => {
			const seen: number[] = [];
			const carried = (node: { $type: number }) => {
				seen.push(node.$type);
			};
			const read = byProject ? await generated('python', 'joined-kept', withUnreadableFlags) : await interpreted('python', withUnreadableFlags(await tableOf('python')));
			using engine = await createEngine(await languageByName('python'), { api: 'strict', nodeStorage: storage });
			read(engine.parse('async def f[T](a: int, *args, **kw): ...\n'), carried);
			return seen;
		};
		const want = await reported(false);
		expect(want.length).toBeGreaterThan(0);
		expect(await reported(true)).toEqual(want);
	});

	it('reports carried nodes in the interpreter order when a split name sits after other fields', async () => {
		const reported = async (byProject: boolean) => {
			const seen: number[] = [];
			const carried = (node: { $type: number }) => {
				seen.push(node.$type);
			};
			const read = byProject ? await generated('rust', 'split-order', unchanged) : await interpreted('rust', unchanged(await tableOf('rust')));
			using engine = await createEngine(await languageByName('rust'), { api: 'strict', nodeStorage: storage });
			read(engine.parse('impl Trait for S { type A<T:> = Vec<T> where T: Copy, T:; }\n'), carried);
			return seen;
		};
		expect(await reported(true)).toEqual(await reported(false));
	});

	it('reads an empty list when no route of a joined name matches, as the interpreter does', async () => {
		const want = await agrees('joined-none', unchanged, 'trait T { type A; }\n');
		expect(JSON.stringify(want)).toContain('"bounds":[]');
		await agrees('split-none', unchanged, 'type A<T> = Vec<T>;\n');
	});

	it('projects the parts of a joined name only when more than one contributes or a split is counted', async () => {
		const { text, diagnostics } = emitThroughPin('src/portable/project.ts', await inputFor('rust', unchanged));
		expect(diagnostics).toEqual([]);
		const reads = text!.match(/const bounds_i\d+ = .*/g) ?? [];
		expect(reads.length).toBeGreaterThan(1);
		expect(reads.filter((line) => !line.includes('= bounds_flat && '))).toEqual([]);
	});

	it('reads a route that counts a split, as the interpreter does', async () => {
		const want = await agrees('split', unchanged, 'type A<T> where T: Clone = Vec<T> where T: Copy;\n');
		expect(JSON.stringify(want)).toContain('"bounds"');
	});
});

interface Tested {
	readonly name: string;
	readonly kind: string;
	readonly plan: (subject: ReturnType<typeof slotSubjects>, kinds: Readonly<Record<string, number>>) => QueryPlan;
	readonly sources: readonly (readonly [source: string, holds: boolean])[];
}

const TESTED: Readonly<Record<string, readonly Tested[]>> = {
	rust: [
		{
			name: 'two steps past the first value, which two values may meet',
			kind: 'TupleTypeElements',
			plan: (subject, kinds) => {
				const rest = (type: string): QueryPlan => ({ op: 'child', ...subject(kinds.TupleTypeElements!, 'items'), anchor: 'rest', of: { op: 'is', self: true, types: [kinds[type]!] } });
				return { op: 'and', of: [rest('U8Keyword'), rest('Identifier')] };
			},
			sources: [
				['type T = (A, u8, B);\n', true],
				['type T = (A, B, u8);\n', true],
				['type T = (u8, A);\n', false]
			]
		},
		{
			name: 'a step to the first value, by what only a node holds',
			kind: 'TupleTypeElements',
			plan: (subject, kinds) => ({ op: 'child', ...subject(kinds.TupleTypeElements!, 'items'), anchor: 'first', of: { op: 'eq', ...subject(kinds.ReferenceType!, 'type'), text: 'str' } }),
			sources: [
				['type T = (&str, u8);\n', true],
				['type T = (u8, &str);\n', false]
			]
		},
		{
			name: 'a step into a token, whose parts are no values it holds',
			kind: 'IntegerLiteralDecimal',
			plan: (subject, kinds) => ({ op: 'child', ...subject(kinds.IntegerLiteralDecimal!, 'suffix'), of: { op: 'not', of: { op: 'is', self: true, types: [kinds.Identifier!] } } }),
			sources: [['const N: u8 = 1u8;\n', false]]
		},
		{
			name: 'a step to a unit, tested by what it is not',
			kind: 'Parameter',
			plan: (subject, kinds) => ({ op: 'child', ...subject(kinds.Parameter!, 'type'), of: { op: 'not', of: { op: 'is', self: true, types: [kinds.U16Keyword!] } } }),
			sources: [
				['fn f(a: u8) {}\n', true],
				['fn f(a: u16) {}\n', false]
			]
		}
	],
	python: [
		{
			name: 'a keyword counted as often as it is written',
			kind: 'ImportPrefix',
			plan: (subject, kinds) => ({ op: 'count', ...subject(kinds.ImportPrefix!, 'dots'), min: 2 }),
			sources: [
				['from .a import b\n', false],
				['from ..a import b\n', true]
			]
		}
	]
};

describe.skipIf(!isBootstrapped(bootstrapDir())).each(Object.entries(TESTED))('a condition of %s reads the same in the generated reader, the interpreter and natively', async (grammar, tested) => {
	const rows = await rowsOf(grammar);
	const language = await languageByName(grammar);
	const kinds = await (async () => {
		using engine = await createEngine(language);
		return engine.kinds as unknown as Readonly<Record<string, number>>;
	})();
	const conditionOf = ({ plan }: Tested): PortableCondition => ({ up: 0, via: [], plan: plan(slotSubjects(rows.querySlots), kinds) });
	const pathOf = async (each: Tested): Promise<(node: object) => string | undefined> => {
		const input = await inputFor(grammar, unchanged);
		const entries = { ...input.entries, [kinds[each.kind]!]: [{ ...probeOf(conditionOf(each)), refinedBy: [], kindId: false }] };
		const { text, diagnostics } = emitThroughPin('src/portable/project.ts', { ...input, entries, retain: ['pathOf'] });
		expect(diagnostics).toEqual([]);
		const file = join(dir, `condition-${grammar}-${tested.indexOf(each)}.ts`);
		writeFileSync(file, `${text}\nexport { pathOf };\n`);
		return ((await import(file)) as { pathOf: (node: object) => string | undefined }).pathOf;
	};
	const generated = new Map<Tested, ReturnType<typeof pathOf>>();
	const generatedPath = (each: Tested) => generated.get(each) ?? generated.set(each, pathOf(each)).get(each)!;

	describe.each(['arena', 'object'] as const)('in %s storage', (nodeStorage) => {
		it.each(tested)('$name', async (each) => {
			using engine = await createEngine(language, { nodeStorage });
			const path = await generatedPath(each);
			for (const [source, expected] of each.sources) {
				const [node] = engine.query(engine.parse(source)).$descendants.ofType(kinds[each.kind] as never) as Iterable<{ readonly $type: number }>;
				const condition = conditionOf(each);
				const native = treeOf(node!)!.query!.planHolds([nodeAddressOf(node as never)!], condition.plan as QueryPlan)[0];
				expect({ source, native, interpreted: conditionReads(rows, node!, condition), generated: isProbe(path(node!)) }).toEqual({ source, native: expected, interpreted: expected, generated: expected });
			}
		});
	});
});

describe.skipIf(!isBootstrapped(bootstrapDir()))('a generated reader whose decorator facts set one modifier', () => {
	it('writes the modifier list as the one conditional list, not a spread of it', async () => {
		const input = await inputFor('python', (held) => held);
		const single = { ...input, arms: input.arms.map((arm) => ({ ...arm, facts: arm.facts.filter((fact) => fact.modifier !== 'static') })) };
		const { text, diagnostics } = emitThroughPin('src/portable/project.ts', single);
		expect(diagnostics).toEqual([]);
		expect(text).toContain("['override']");
		expect(text).not.toMatch(/modifiers: \[\s*\.\.\./);
	});
});
