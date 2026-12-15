import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { decidesKindId, otherTested, portablePathHasFacts, readableEntries, readableFlags, readSlots, textBuilt } from '@sittir/common/engine';
import { NODE_MODEL_FILE, PORTABLE_TABLE_FILE } from '@sittir/model/grammars';
import type { NodeModelRecord } from '@sittir/model/node-model';
import type { PortableBuildArm, PortableBuildTable, PortableRows } from '@sittir/types';
import { resolvedModelNodes } from '../bindings/input.ts';
import { PORTABLE_SURFACE_FILE } from '../grammars.ts';
import type { ProjectionArm, ProjectionEmitInput } from './inputs/portable-project.ts';

const testedOf = (rows: PortableRows, path: string, kind: number): ProjectionArm['tested'] => {
	const at = { $type: kind } as never;
	const base = [...readSlots(rows, at, path, [])];
	return {
		base,
		byFlag: Object.fromEntries(Object.keys(rows.flags[kind] ?? {}).map((flag) => [flag, [...readSlots(rows, at, path, [flag])].filter((slot) => !base.includes(slot))])),
		others: [...otherTested(rows, at, path)]
	};
};

const distinct = <T>(items: readonly T[]): T[] => [...new Map(items.map((item) => [JSON.stringify(item), item] as const)).values()];

const readTogether = (arms: readonly PortableBuildArm[]): PortableBuildArm => {
	if (arms.length === 1 || new Set(arms.map((arm) => JSON.stringify(arm))).size === 1) return arms[0]!;
	const readOnly = distinct(arms.flatMap((arm) => arm.readOnly ?? []));
	const facts = distinct(arms.flatMap((arm) => arm.facts ?? []));
	return {
		...Object.assign({}, ...[...arms].reverse()),
		when: distinct(arms.flatMap((arm) => arm.when)),
		slots: distinct(arms.flatMap((arm) => arm.slots)),
		presets: distinct(arms.flatMap((arm) => arm.presets)),
		flags: Object.assign({}, ...[...arms].reverse().map((arm) => arm.flags)),
		...(readOnly.length === 0 ? {} : { readOnly }),
		...(facts.length === 0 ? {} : { facts }),
		...(arms.every((arm) => arm.carriesNode === true) ? { carriesNode: true as const } : {})
	};
};

const armsOf = (rows: PortableRows, table: PortableBuildTable): ProjectionEmitInput['arms'] =>
	Object.entries(table.paths).flatMap(([path, { arms: found }]) => {
		const arms = [...Map.groupBy(found, (arm) => arm.kind).values()].map(readTogether);
		return arms.map((arm) => ({
			path,
			kind: arm.kind,
			arm,
			readable: readableFlags(arm),
			flags: Object.fromEntries(Object.entries(rows.flags[arm.kind] ?? {}).flatMap(([flag, plan]) => (plan === null ? [] : [[flag, plan]]))),
			facts: rows.table.facts?.[arm.kind] ?? [],
			textBuilt: textBuilt(table, arm),
			tested: testedOf(rows, path, arm.kind)
		}));
	});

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
								held: [...new Map([...(known?.held ?? []), ...within.slots].map((held) => [held.name, held])).values()],
								tokens: { ...known?.tokens, ...Object.fromEntries(Object.entries(seat.tokens ?? {}).map(([text, token]) => [token, text])) }
							});
						}
	return [...found.values()];
};

const slotFactsOf = async (grammar: string, outDir: string, sittirDir: string, rows: PortableRows): Promise<Pick<ProjectionEmitInput, 'hoisted' | 'single' | 'root' | 'kindNames'>> => {
	const { nativeSlots } = (await importFresh(join(outDir, 'wrap.ts'))) as { nativeSlots: Readonly<Record<number, object>> };
	const record = JSON.parse(readFileSync(join(sittirDir, NODE_MODEL_FILE), 'utf8')) as NodeModelRecord;
	const nodes = new Map(resolvedModelNodes(record.nodes).map((node) => [node.kindId, node]));
	const root = resolvedModelNodes(record.nodes).find((node) => node.kind === record.root)?.kindId;
	if (root === undefined) throw new Error(`portable projection: the root kind ${record.root} of ${grammar} has no kind id`);
	const single = Object.keys(rows.querySlots).map((kind) => {
		const node = nodes.get(Number(kind));
		const slots = node !== undefined && 'slots' in node ? node.slots : [];
		return [Number(kind), slots.flatMap((slot) => (slot.multiple ? [] : [slot.propertyName]))] as const;
	});
	return { hoisted: Object.fromEntries(Object.entries(nativeSlots).map(([kind, reads]) => [Number(kind), Object.keys(reads)])), single: Object.fromEntries(single), root, kindNames: Object.fromEntries(resolvedModelNodes(record.nodes).flatMap((node) => (node.kindId === undefined ? [] : [[node.kindId, node.kind] as const]))) };
};

const importFresh = (file: string): Promise<unknown> => import(`${pathToFileURL(file).href}?t=${Date.now()}`);

export const projectionInputOf = async (grammar: string, outDir: string, sittirDir: string, natives: string, tableOf: (table: PortableBuildTable) => PortableBuildTable = (table) => table): Promise<ProjectionEmitInput> => {
	const rows = ((await importFresh(join(outDir, PORTABLE_SURFACE_FILE))) as { rows: PortableRows }).rows;
	const table = tableOf(((await importFresh(join(outDir, PORTABLE_TABLE_FILE))) as { build: PortableBuildTable }).build);
	return inputFrom(grammar, rows, table, await slotFactsOf(grammar, outDir, sittirDir, rows), natives);
};

const inputFrom = (grammar: string, rows: PortableRows, table: PortableBuildTable, facts: Pick<ProjectionEmitInput, 'hoisted' | 'single' | 'root' | 'kindNames'>, natives: string): ProjectionEmitInput => ({
	...facts,
	arms: armsOf(rows, table),
	containers: containersOf(table),
	grammar,
	imports: { values: '@sittir/common/portable/utils', natives },
	querySlots: rows.querySlots,
	fixedText: rows.table.fixedText,
	folds: table.folds ?? {},
	meaning: Object.fromEntries(Object.entries(table.delimiters ?? {}).flatMap(([kind, held]) => (held.meaning === undefined ? [] : [[Number(kind), held.meaning]]))),
	tokens: table.tokens ?? {},
	readOnly: Object.fromEntries(Object.entries(table.delimiters ?? {}).flatMap(([kind, held]) => (held.readOnly === undefined ? [] : [[Number(kind), Object.entries(held.readOnly).map(([facet, slots]) => ({ facet, slots, ...(held.spellings?.[facet] === undefined ? {} : { spellings: held.spellings[facet] }) }))]]))),
	contentTokens: Object.fromEntries(Object.entries(table.delimiters ?? {}).flatMap(([kind, held]) => (held.content === undefined ? [] : [[Number(kind), held.content]]))),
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

