import { type PortableBuildArm, type PortableBuildTable, type PortableSeat, containerSlots, readableModifiers, textBuilt, textPickOf } from '@sittir/model/portable-table';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readableEntries } from '@sittir/common/engine';
import { NODE_MODEL_FILE } from '@sittir/model/grammars';
import type { NodeModelRecord } from '@sittir/model/node-model';
import { slotClaimsOf } from '@sittir/model/portable-unread';
import type { PortableRows } from '@sittir/types';
import { resolvedModelNodes } from '../bindings/input.ts';
import { PORTABLE_SURFACE_FILE } from '../grammars.ts';
import type { PathsEmitInput, PortableReadInput, ProjectionEmitInput } from './inputs/portable-project.ts';
import { idPathOf } from './overlays/portable/id-paths.ts';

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
		modifiers: Object.assign({}, ...[...arms].reverse().map((arm) => arm.modifiers)),
		...(readOnly.length === 0 ? {} : { readOnly }),
		...(facts.length === 0 ? {} : { facts }),
		...(arms.every((arm) => arm.carriesNode === true) ? { carriesNode: true as const } : {})
	};
};

const slotNumbersIn = (value: unknown, kind: number): ReadonlySet<number> => {
	const found = new Set<number>();
	const visit = (held: unknown): void => {
		if (Array.isArray(held)) held.forEach(visit);
		else if (typeof held === 'object' && held !== null)
			for (const [key, inner] of Object.entries(held)) {
				if (key !== 'slots' || typeof inner !== 'object' || inner === null) visit(inner);
				else if (Object.hasOwn(inner, kind)) found.add((inner as Readonly<Record<number, number>>)[kind]!);
			}
	};
	visit(value);
	return found;
};

const testedSlots = ({ table, querySlots, modifiers }: PortableRows, path: string, kind: number): ProjectionEmitInput['arms'][number]['tested'] => {
	const entries = table.entries[kind] ?? [];
	const testsOf = (keep: (at: string) => boolean): ReadonlySet<number> => slotNumbersIn(entries.filter((entry) => keep(entry.path)).map((entry) => entry.test), kind);
	const accessorsOf = (numbers: ReadonlySet<number>): readonly string[] => (querySlots[kind] ?? []).flatMap(([accessor, number]) => (numbers.has(number) ? [accessor] : []));
	const own = testsOf((at) => at === path);
	return {
		base: accessorsOf(own),
		byModifier: Object.fromEntries(Object.entries(modifiers[kind] ?? {}).map(([modifier, plan]) => [modifier, accessorsOf(slotNumbersIn(plan, kind).difference(own))])),
		others: accessorsOf(testsOf((at) => at !== path).difference(own))
	};
};

const armsOf = (rows: PortableRows, table: PortableBuildTable): ProjectionEmitInput['arms'] => {
	return Object.entries(table.paths).flatMap(([path, { arms: found, heldSlots = [] }]) => {
		const arms = [...Map.groupBy(found, (arm) => JSON.stringify([arm.kind, textPickOf(arm) ?? null])).values()].map(readTogether);
		return arms.map((arm) => ({
			path,
			kind: arm.kind,
			arm,
			...(textPickOf(arm) === undefined ? {} : { pick: textPickOf(arm)! }),
			readable: readableModifiers(arm),
			modifiers: Object.fromEntries(Object.entries(rows.modifiers[arm.kind] ?? {}).flatMap(([modifier, plan]) => (plan === null ? [] : [[modifier, plan]]))),
			facts: rows.table.facts?.[arm.kind] ?? [],
			textBuilt: textBuilt(table, arm),
			heldSlots,
			tested: testedSlots(rows, path, arm.kind)
		}));
	});
};

const seatKey = (seat: PortableSeat): string => JSON.stringify({ ...seat, at: undefined, within: (seat.within ?? []).map(({ key, through, sets }) => ({ key, through, sets })) });

const distinctSeats = (seats: readonly PortableSeat[]): readonly PortableSeat[] => [...new Map(seats.map((seat) => [seatKey(seat), seat] as const)).values()];

const containersOf = (rows: PortableRows, table: PortableBuildTable): ProjectionEmitInput['containers'] => {
	const found = new Map<number, ProjectionEmitInput['containers'][number]>();
	const unwrapping = containerSlots(table);
	for (const { arms } of Object.values(table.paths))
		for (const arm of arms)
			for (const slot of arm.slots)
				for (const seat of slot.seats.filter((candidate) => candidate.many !== true))
					for (const [index, within] of (seat.within ?? []).entries())
						if (within.slots !== undefined || (index === (seat.within ?? []).length - 1 && (rows.querySlots[seat.at[0]] ?? []).some((entry) => entry[0] === within.key))) {
							const known = found.get(seat.at[0]);
							found.set(seat.at[0], {
								kind: seat.at[0],
								key: within.key,
								kinds: [...new Set([...(known?.kinds ?? []), ...seat.kinds])].sort((x, y) => x - y),
								held: [...new Map([...(known?.held ?? []), ...(within.slots ?? [])].map((held) => [held.name, held])).values()],
								seats: distinctSeats((unwrapping.get(seat.at[0]) ?? []).flatMap((route) => route.seats)),
								tokens: { ...known?.tokens, ...Object.fromEntries(Object.entries(seat.tokens ?? {}).map(([text, token]) => [token, text])) }
							});
						}
	return [...found.values()];
};

const slotFactsOf = async (grammar: string, outDir: string, sittirDir: string): Promise<Pick<ProjectionEmitInput, 'hoisted' | 'root' | 'kindNames'>> => {
	const { nativeSlots } = (await importFresh(join(outDir, 'wrap.ts'))) as { nativeSlots: Readonly<Record<number, object>> };
	const record = JSON.parse(readFileSync(join(sittirDir, NODE_MODEL_FILE), 'utf8')) as NodeModelRecord;
	const root = resolvedModelNodes(record.nodes).find((node) => node.kind === record.root)?.kindId;
	if (root === undefined) throw new Error(`portable projection: the root kind ${record.root} of ${grammar} has no kind id`);
	return { hoisted: Object.fromEntries(Object.entries(nativeSlots).map(([kind, reads]) => [Number(kind), Object.keys(reads)])), root, kindNames: Object.fromEntries(resolvedModelNodes(record.nodes).flatMap((node) => (node.kindId === undefined ? [] : [[node.kindId, node.kind] as const]))) };
};

const importFresh = (file: string): Promise<unknown> => import(`${pathToFileURL(file).href}?t=${Date.now()}`);

const VALUES_MODULE = '@sittir/common/portable/utils';

export interface ReaderInputs {
	readonly paths: PathsEmitInput;
	readonly project: ProjectionEmitInput;
}

export const readerInputsOf = async (grammar: string, outDir: string, sittirDir: string, table: PortableBuildTable, imports: Pick<ProjectionEmitInput['imports'], 'natives' | 'paths'>): Promise<ReaderInputs> => {
	const rows = ((await importFresh(join(outDir, PORTABLE_SURFACE_FILE))) as { rows: PortableRows }).rows;
	const { hoisted, ...facts } = await slotFactsOf(grammar, outDir, sittirDir);
	const read: PortableReadInput = { hoisted, querySlots: rows.querySlots, slots: table.slots ?? {} };
	const { fixedText } = rows.table;
	const entries = Object.fromEntries(Object.entries(rows.table.entries).map(([kind, all]) => [Number(kind), slotClaimsOf(readableEntries(all))]));
	const idPaths = Object.fromEntries(Object.keys(rows.table.entries).flatMap((kind) => {
		const path = idPathOf(rows.table, Number(kind));
		return path === undefined ? [] : [[Number(kind), path] as const];
	}));
	return {
		paths: { ...read, imports: { values: VALUES_MODULE }, fixedText, entries },
		project: { ...facts, ...read, imports: { values: VALUES_MODULE, ...imports }, fixedText, entries, idPaths, ...tableInput(rows, table), grammar }
	};
};

const tableInput = (rows: PortableRows, table: PortableBuildTable): Pick<ProjectionEmitInput, 'arms' | 'containers' | 'folds' | 'meaning' | 'tokens' | 'readOnly' | 'contentTokens'> => ({
	arms: armsOf(rows, table),
	containers: containersOf(rows, table),
	folds: table.folds ?? {},
	meaning: Object.fromEntries(Object.entries(table.delimiters ?? {}).flatMap(([kind, held]) => (held.meaning === undefined ? [] : [[Number(kind), held.meaning]]))),
	tokens: table.tokens ?? {},
	readOnly: Object.fromEntries(Object.entries(table.delimiters ?? {}).flatMap(([kind, held]) => (held.readOnly === undefined ? [] : [[Number(kind), Object.entries(held.readOnly).map(([facet, slots]) => ({ facet, slots, ...(held.spellings?.[facet] === undefined ? {} : { spellings: held.spellings[facet] }) }))]]))),
	contentTokens: Object.fromEntries(Object.entries(table.delimiters ?? {}).flatMap(([kind, held]) => (held.content === undefined ? [] : [[Number(kind), held.content]])))
});
