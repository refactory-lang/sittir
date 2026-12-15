import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspect, isDeepStrictEqual } from 'node:util';
import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { classifierOf, hasKind, portablePathHasFacts } from '@sittir/common/portable';
import { portableRuntime } from '@sittir/common/engine';
import { accessedValues, storedValues, valueText } from '@sittir/common/portable/utils';
import { REPO_ROOT } from '@sittir/codegen/grammars';
import { loadCorpusEntries } from '@sittir/codegen/corpus';
import type { PortableBuildTable, PortableRows } from '@sittir/types';
import type { NodeModelRecord } from '@sittir/model/node-model';
import { resolvedModelNodes } from '../../codegen/src/bindings/input.ts';
import { bootstrapDir, isBootstrapped } from '../../codegen/src/bootstrap/bootstrap.ts';
import type { ProjectionEmitInput } from '../../codegen/src/emitters/inputs/portable-project.ts';
import { emitThroughPin } from '../../codegen/src/emitters/pinned/__tests__/support.ts';
import { readableEntries, readableFlags } from '../../common/src/portable/facts.ts';
import { languageByName } from '../src/languages.ts';

const GRAMMARS = ['python', 'typescript'] as const;

const dir = mkdtempSync(join(tmpdir(), 'sittir-portable-projection-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const rowsOf = async (grammar: string): Promise<PortableRows> => ((await import(join(REPO_ROOT, 'packages', grammar, 'src/portable/index.ts'))) as { rows: PortableRows }).rows;

const tableOf = async (grammar: string): Promise<PortableBuildTable> =>
	((await import(join(REPO_ROOT, 'packages', grammar, 'src/portable/table.ts'))) as { build: PortableBuildTable }).build;

const GETTER = { path: 'declaration.member.property.getter', kind: 359, container: 321 } as const;

const heldBeside = (table: PortableBuildTable, container: number): ProjectionEmitInput['arms'][number]['held'] => {
	for (const path of Object.values(table.paths))
		for (const arm of path.arms)
			for (const seat of arm.slots.flatMap((slot) => slot.seats))
				if (seat.at[0] === container) for (const within of seat.within ?? []) if (within.slots !== undefined) return within.slots;
	return [];
};

const armOf = (rows: PortableRows, table: PortableBuildTable): ProjectionEmitInput['arms'][number] => {
	const arm = table.paths[GETTER.path]!.arms.find((found) => found.kind === GETTER.kind)!;
	return {
		path: GETTER.path,
		kind: GETTER.kind,
		arm,
		readable: readableFlags(arm),
		flags: Object.fromEntries(Object.entries(rows.flags[GETTER.kind] ?? {}).flatMap(([flag, plan]) => (plan === null ? [] : [[flag, plan]]))),
		facts: (rows.table.facts?.[GETTER.kind] ?? []).filter((fact) => fact.container === GETTER.container),
		held: heldBeside(table, GETTER.container)
	};
};

const slotFactsOf = async (grammar: string, rows: PortableRows): Promise<Pick<ProjectionEmitInput, 'hoisted' | 'single'>> => {
	using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
	const { nativeSlots } = (await import(join(REPO_ROOT, 'packages', grammar, 'src/wrap.ts'))) as { nativeSlots: Readonly<Record<number, object>> };
	const record = JSON.parse(readFileSync(join(REPO_ROOT, 'packages', grammar, '.sittir/node-model.json5'), 'utf8')) as NodeModelRecord;
	const nodes = new Map(resolvedModelNodes(record.nodes).map((node) => [node.kind, node]));
	const single = Object.keys(rows.querySlots).map((kind) => {
		const node = nodes.get(engine.trivia.kindName(Number(kind))!);
		const slots = node !== undefined && 'slots' in node ? node.slots : [];
		return [Number(kind), slots.flatMap((slot) => (slot.multiple ? [] : [slot.propertyName]))] as const;
	});
	return { hoisted: Object.fromEntries(Object.entries(nativeSlots).map(([kind, reads]) => [Number(kind), Object.keys(reads)])), single: Object.fromEntries(single) };
};

const inputOf = async (grammar: string, rows: PortableRows, arms: ProjectionEmitInput['arms'] = []): Promise<ProjectionEmitInput> => ({
	...(await slotFactsOf(grammar, rows)),
	arms,
	grammar,
	imports: { values: '@sittir/common/portable/utils', natives: join(REPO_ROOT, 'packages', grammar, 'src/wrap.ts') },
	querySlots: rows.querySlots,
	fixedText: rows.table.fixedText,
	entries: Object.fromEntries(
		Object.entries(rows.table.entries).map(([kind, all]) => {
			const readable = readableEntries(all);
			return [
				kind,
				readable.map((entry, at) => ({
					path: entry.path,
					test: entry.test.map(({ via, plan }) => ({ via, plan })),
					refinedBy: readable.flatMap((other, by) => (by !== at && other.path !== entry.path && portablePathHasFacts(entry.path, other.path) ? [by] : []))
				}))
			];
		})
	)
});

const emitted = (grammar: string, input: ProjectionEmitInput): string => {
	const moduleFile = join(dir, `${grammar}-project.ts`);
	const { text, diagnostics } = emitThroughPin('src/portable/project.ts', input);
	expect(diagnostics).toEqual([]);
	writeFileSync(moduleFile, text!);
	return moduleFile;
};

type Getter = (node: unknown, container: unknown, read: (value: unknown) => unknown) => unknown;

const show = (value: unknown): string => inspect(value, { depth: 6, breakLength: 160, customInspect: false });

const member = (text: string): string => `class C:\n${text}`;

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
			const { pathOf } = (await import(emitted(grammar, await inputOf(grammar, rows)))) as { pathOf: (node: unknown) => string | undefined };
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

	it('reads the python getter as today, from the method and the definition that decorates it', async () => {
		const rows = await rowsOf('python');
		const arm = armOf(rows, await tableOf('python'));
		const generated = (await import(emitted('python-getter', await inputOf('python', rows, [arm])))) as Record<string, Getter>;
		const getter = generated[`declaration_member_property_getter$${GETTER.kind}`]!;
		for (const nodeStorage of ['object', 'arena'] as const) {
			using engine = await createEngine(await languageByName('python'), { api: 'strict', nodeStorage });
			const today = (await portableRuntime(engine)).read;
			const differ: string[] = [];
			const seen = new Set<object>();
			let getters = 0;
			const visit = (node: unknown): void => {
				if (!hasKind(node) || seen.has(node)) return;
				seen.add(node);
				if (node.$type === GETTER.container) {
					const [definition] = storedValues(node, 'definition', '_definition');
					const read = today(node) as { readonly $path?: string };
					const got = hasKind(definition) && definition.$type === GETTER.kind ? getter(definition, node, today) : undefined;
					const want = read.$path === GETTER.path ? read : undefined;
					if (want !== undefined) getters += 1;
					if (!isDeepStrictEqual(got, want)) differ.push(`${nodeStorage} ${valueText(node, () => undefined)}\n  today ${show(want)}\n  generated ${show(got)}`);
				}
				for (const [accessor, , keyword, storage, , blank, spellings] of rows.querySlots[node.$type] ?? [])
					for (const item of keyword !== undefined || blank !== undefined || spellings !== undefined ? accessedValues(node, accessor) : storedValues(node, accessor, storage)) visit(item);
			};
			for (const source of [...GETTER_CASES, ...loadCorpusEntries('python').map((entry) => entry.source)]) visit(engine.parse(source));
			expect(getters).toBeGreaterThan(0);
			expect(differ.slice(0, 4)).toEqual([]);
		}
	}, 300_000);
});

