import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inspect, isDeepStrictEqual } from 'node:util';
import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { classifierOf, hasKind, portablePathHasFacts } from '@sittir/common/portable';
import { portableRuntime } from '@sittir/common/engine';
import { accessedValues, storedValues } from '@sittir/common/portable/utils';
import { REPO_ROOT } from '@sittir/codegen/grammars';
import { loadCorpusEntries } from '@sittir/codegen/corpus';
import type { PortableBuildTable, PortableRows } from '@sittir/types';
import type { NodeModelRecord } from '@sittir/model/node-model';
import { resolvedModelNodes } from '../../codegen/src/bindings/input.ts';
import { bootstrapDir, isBootstrapped } from '../../codegen/src/bootstrap/bootstrap.ts';
import type { ProjectionArm, ProjectionEmitInput } from '../../codegen/src/emitters/inputs/portable-project.ts';
import { emitThroughPin } from '../../codegen/src/emitters/pinned/__tests__/support.ts';
import { decidesKindId, otherTested, readSlots } from '../../common/src/portable/classify.ts';
import { readableEntries, readableFlags, textBuilt } from '../../common/src/portable/facts.ts';
import { languageByName } from '../src/languages.ts';

const GRAMMARS = ['python', 'typescript'] as const;
const KNOWN_GAPS: Readonly<Record<string, number>> = { python: 0, typescript: 0, go: 0, java: 4, rust: 3 };
const READ_GRAMMARS = (process.env.READ_GRAMMARS ?? 'python,typescript,rust,java,go').split(',');

mkdirSync(join(REPO_ROOT, 'packages/tools/node_modules/.cache'), { recursive: true });
const dir = mkdtempSync(join(REPO_ROOT, 'packages/tools/node_modules/.cache/portable-projection-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const rowsOf = async (grammar: string): Promise<PortableRows> => ((await import(join(REPO_ROOT, 'packages', grammar, 'src/portable/index.ts'))) as { rows: PortableRows }).rows;

const tableOf = async (grammar: string): Promise<PortableBuildTable> =>
	((await import(join(REPO_ROOT, 'packages', grammar, 'src/portable/table.ts'))) as { build: PortableBuildTable }).build;

const testedOf = (rows: PortableRows, path: string, kind: number): ProjectionArm['tested'] => {
	const at = { $type: kind } as never;
	const base = [...readSlots(rows, at, path, [])];
	return {
		base,
		byFlag: Object.fromEntries(Object.keys(rows.flags[kind] ?? {}).map((flag) => [flag, [...readSlots(rows, at, path, [flag])].filter((slot) => !base.includes(slot))])),
		others: [...otherTested(rows, at, path)]
	};
};

const armsOf = (rows: PortableRows, table: PortableBuildTable): ProjectionEmitInput['arms'] =>
	Object.entries(table.paths).flatMap(([path, { arms }]) =>
		arms.map((arm) => ({
			path,
			kind: arm.kind,
			arm,
			readable: readableFlags(arm),
			flags: Object.fromEntries(Object.entries(rows.flags[arm.kind] ?? {}).flatMap(([flag, plan]) => (plan === null ? [] : [[flag, plan]]))),
			facts: rows.table.facts?.[arm.kind] ?? [],
			textBuilt: textBuilt(table, arm),
			tested: testedOf(rows, path, arm.kind)
		}))
	);

const containersOf = (table: PortableBuildTable): ProjectionEmitInput['containers'] => {
	const found = new Map<number, ProjectionEmitInput['containers'][number]>();
	for (const { arms } of Object.values(table.paths))
		for (const arm of arms)
			for (const slot of arm.slots)
				for (const seat of slot.seats)
					for (const within of seat.within ?? [])
						if (within.slots !== undefined) {
							const known = found.get(seat.at[0]);
							found.set(seat.at[0], {
								kind: seat.at[0],
								key: within.key,
								kinds: [...new Set([...(known?.kinds ?? []), ...seat.kinds])].sort((x, y) => x - y),
								held: [...new Map([...(known?.held ?? []), ...within.slots].map((held) => [held.name, held])).values()]
							});
						}
	return [...found.values()];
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

const inputOf = async (grammar: string, rows: PortableRows, table?: PortableBuildTable): Promise<ProjectionEmitInput> => ({
	...(await slotFactsOf(grammar, rows)),
	arms: table === undefined ? [] : armsOf(rows, table),
	containers: table === undefined ? [] : containersOf(table),
	grammar,
	imports: { values: '@sittir/common/portable/utils', natives: join(REPO_ROOT, 'packages', grammar, 'src/wrap.ts') },
	querySlots: rows.querySlots,
	fixedText: rows.table.fixedText,
	folds: table?.folds ?? {},
	meaning: Object.fromEntries(Object.entries(table?.delimiters ?? {}).flatMap(([kind, held]) => (held.meaning === undefined ? [] : [[Number(kind), held.meaning]]))),
	tokens: table?.tokens ?? {},
	readOnly: Object.fromEntries(Object.entries(table?.delimiters ?? {}).flatMap(([kind, held]) => (held.readOnly === undefined ? [] : [[Number(kind), Object.entries(held.readOnly).map(([facet, slots]) => ({ facet, slots, ...(held.spellings?.[facet] === undefined ? {} : { spellings: held.spellings[facet] }) }))]]))),
	contentTokens: Object.fromEntries(Object.entries(table?.delimiters ?? {}).flatMap(([kind, held]) => (held.content === undefined ? [] : [[Number(kind), held.content]]))),
	entries: Object.fromEntries(
		Object.entries(rows.table.entries).map(([kind, all]) => {
			const readable = readableEntries(all);
			return [
				kind,
				readable.map((entry, at) => ({
					path: entry.path,
					test: entry.test.map(({ via, plan }) => ({ via, plan })),
					refinedBy: readable.flatMap((other, by) => (by !== at && other.path !== entry.path && portablePathHasFacts(entry.path, other.path) ? [by] : [])),
					kindId: decidesKindId(entry)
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

	it.each(READ_GRAMMARS)('reads every %s corpus file as today does, in both storages', async (grammar) => {
		const rows = await rowsOf(grammar);
		const table = await tableOf(grammar);
		const input = await inputOf(grammar, rows, table);
		const { text, diagnostics } = emitThroughPin('src/portable/project.ts', input);
		if (text === undefined) throw new Error(JSON.stringify(diagnostics.slice(0, 3)));
		writeFileSync(join(dir, `${grammar}-reader.ts`), text);
		if (process.env.KEEP_EMITTED !== undefined) writeFileSync(join(process.env.KEEP_EMITTED, `${grammar}-project.ts`), text);
		const { project } = (await import(join(dir, `${grammar}-reader.ts`))) as { project: (value: unknown, carried?: (node: { $type: number }, carry: unknown) => void) => unknown };
		const sources = [...(grammar === 'python' ? GETTER_CASES : []), ...loadCorpusEntries(grammar).map((entry) => entry.source)];
		const report = { files: 0, same: 0, kinds: new Map<string, number>() };
		for (const nodeStorage of ['object', 'arena'] as const) {
			using engine = await createEngine(await languageByName(grammar), { api: 'strict', nodeStorage });
			const today = (await portableRuntime(engine)).read;
			for (const source of sources) {
				const root = engine.parse(source);
				const want: unknown[] = [];
				const got: unknown[] = [];
				const a = today(root, (node, carry) => want.push([engine.trivia.kindName(node.$type), (carry as { reason: string }).reason]));
				const b = project(root, (node, carry) => got.push([engine.trivia.kindName(node.$type), (carry as { reason: string }).reason]));
				report.files += 1;
				if (sameRead(a, b) && isDeepStrictEqual(want, got)) report.same += 1;
				else {
					const signature = firstDifference(a, b, engine.trivia.kindName) ?? `carried ${show(want.find((entry, i) => !isDeepStrictEqual(entry, got[i])))} / ${show(got.find((entry, i) => !isDeepStrictEqual(entry, want[i])))}`;
					const tagged = `${signature.slice(0, 120)} @ ${JSON.stringify(source.slice(0, 90))}`; report.kinds.set(tagged, (report.kinds.get(tagged) ?? 0) + 1);
				}
			}
		}
		const top = [...report.kinds].sort(([, a], [, b]) => b - a).slice(0, 12).map(([signature, count]) => `${count}  ${signature}`);
		console.log(`PROJECTION ${grammar}: ${report.same}/${report.files} files equal; ${diagnostics.length} arms not generated${diagnostics.map((d) => `\n  ! ${d.message}`).join("")}\n${top.join('\n')}`);
		expect(report.files - report.same).toBeLessThanOrEqual(KNOWN_GAPS[grammar] ?? Number.POSITIVE_INFINITY);
	}, 600_000);
});
