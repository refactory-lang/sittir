import { type PortableBuildArm, type PortableBuildTable, type PortableSeat, containerSlots, readableModifiers, textBuilt, textPickOf } from '@semmetree/model/portable-table';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { VOCABULARY_DIR } from '../bindings/facts.ts';
import { readableEntries } from '../bindings/read-entries.ts';
import { compositionOf, contractTreePaths, readVocabulary } from '../bindings/vocabulary.ts';
import { NODE_MODEL_FILE } from '@semmetree/model/grammars';
import type { NodeModelRecord } from '@semmetree/model/node-model';
import { slotClaimsOf } from '@semmetree/model/portable-unread';
import type { PortableReadTable } from '@semmetree/model/portable-read-table';
import type { LanguageSlots } from '@semmetree/types';
import { resolvedModelNodes } from '../bindings/input.ts';
import type { PathsEmitInput, PortableReadInput, ProjectionEmitInput } from './inputs/portable-project.ts';
import type { PortableIsEmitInput } from './inputs/portable-is.ts';
import type { PortableQueryEmitInput } from './inputs/portable-query.ts';
import type { PortableStructuresEmitInput } from './inputs/portable-structures.ts';
import { readsStating, structurePathsAt } from './overlays/portable/namespaces.ts';
import { claimedTextsOf, guardedPathsOf, textKindsOf } from './overlays/portable/guarded-paths.ts';
import { idPathOf } from './overlays/portable/id-paths.ts';
import { askedPlansOf } from './overlays/portable/path-values.ts';
import { listedModifiersOf, steppedGuardsOf, steppedKindsOf } from './overlays/portable/stepped-kinds.ts';
import { slotTableOf, type SlotTable } from '@semmetree/model/slot-rows';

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

const readForm = (arm: PortableBuildArm): PortableBuildArm => ({ ...arm, slots: arm.slots.map((slot) => (slot.readsAsList === true ? { ...slot, list: true } : slot)) });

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

const testedSlots = ({ entries: claims, modifiers }: PortableReadTable, querySlots: SlotTable, path: string, kind: number): ProjectionEmitInput['arms'][number]['tested'] => {
	const entries = claims[kind] ?? [];
	const testsOf = (keep: (at: string) => boolean): ReadonlySet<number> => slotNumbersIn(entries.filter((entry) => keep(entry.path)).map((entry) => entry.test), kind);
	const accessorsOf = (numbers: ReadonlySet<number>): readonly string[] => (querySlots[kind] ?? []).flatMap(([accessor, number]) => (numbers.has(number) ? [accessor] : []));
	const own = testsOf((at) => at === path);
	return {
		base: accessorsOf(own),
		byModifier: Object.fromEntries(Object.entries(modifiers[kind] ?? {}).map(([modifier, plan]) => [modifier, accessorsOf(slotNumbersIn(plan, kind).difference(own))])),
		others: accessorsOf(testsOf((at) => at !== path).difference(own))
	};
};

const armsOf = (read: PortableReadTable, querySlots: SlotTable, table: PortableBuildTable): ProjectionEmitInput['arms'] => {
	return Object.entries(table.paths).flatMap(([path, { arms: found, heldSlots = [] }]) => {
		const arms = [...Map.groupBy(found, (arm) => JSON.stringify([arm.kind, textPickOf(arm) ?? null])).values()].map(readTogether).map(readForm);
		return arms.map((arm) => ({
			path,
			kind: arm.kind,
			arm,
			...(textPickOf(arm) === undefined ? {} : { pick: textPickOf(arm)! }),
			readable: readableModifiers(arm),
			modifiers: Object.fromEntries(Object.entries(read.modifiers[arm.kind] ?? {}).flatMap(([modifier, plan]) => (plan === null ? [] : [[modifier, plan]]))),
			facts: read.facts[arm.kind] ?? [],
			textBuilt: textBuilt(table, arm),
			...(table.commentTexts?.[path]?.[arm.kind] === undefined ? {} : { commentText: table.commentTexts[path]![arm.kind]! }),
			heldSlots,
			tested: testedSlots(read, querySlots, path, arm.kind)
		}));
	});
};

const seatKey = (seat: PortableSeat): string => JSON.stringify({ ...seat, at: undefined, within: (seat.within ?? []).map(({ key, through, sets }) => ({ key, through, sets })) });

const distinctSeats = (seats: readonly PortableSeat[]): readonly PortableSeat[] => [...new Map(seats.map((seat) => [seatKey(seat), seat] as const)).values()];

const containersOf = (querySlots: SlotTable, table: PortableBuildTable): ProjectionEmitInput['containers'] => {
	const found = new Map<number, ProjectionEmitInput['containers'][number]>();
	const unwrapping = containerSlots(table);
	for (const { arms } of Object.values(table.paths))
		for (const arm of arms)
			for (const slot of arm.slots)
				for (const seat of slot.seats.filter((candidate) => candidate.many !== true))
					for (const [index, within] of (seat.within ?? []).entries())
						if (within.slots !== undefined || (index === (seat.within ?? []).length - 1 && (querySlots[seat.at[0]] ?? []).some((entry) => entry[0] === within.key))) {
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

const slotFactsOf = async (grammar: string, outDir: string, semmetreeDir: string): Promise<Pick<ProjectionEmitInput, 'hoisted' | 'querySlots' | 'root' | 'kindNames'>> => {
	const { nativeSlot } = (await importFresh(join(outDir, 'objects', 'read.ts'))) as { nativeSlot: (kind: number, accessor: string) => unknown };
	const querySlots = slotTableOf((await importFresh(join(outDir, 'slots.ts'))) as LanguageSlots);
	const record = JSON.parse(readFileSync(join(semmetreeDir, NODE_MODEL_FILE), 'utf8')) as NodeModelRecord;
	const root = resolvedModelNodes(record.nodes).find((node) => node.kind === record.root)?.kindId;
	if (root === undefined) throw new Error(`portable projection: the root kind ${record.root} of ${grammar} has no kind id`);
	const hoisted = Object.fromEntries(
		Object.entries(querySlots).flatMap(([kind, rows]) => {
			const accessors = rows.map(([accessor]) => accessor).filter((accessor) => nativeSlot(Number(kind), accessor) !== undefined);
			return accessors.length === 0 ? [] : [[Number(kind), accessors] as const];
		})
	);
	return { querySlots, hoisted, root, kindNames: Object.fromEntries(resolvedModelNodes(record.nodes).flatMap((node) => (node.kindId === undefined ? [] : [[node.kindId, node.kind] as const]))) };
};

const importFresh = (file: string): Promise<unknown> => import(`${pathToFileURL(file).href}?t=${Date.now()}`);

const VALUES_MODULE = '@semmetree/common/portable/utils';
const GUARD_VALUES_MODULE = '@semmetree/common/portable/guards';

export interface PortableModuleInputs {
	readonly paths: PathsEmitInput;
	readonly is: PortableIsEmitInput;
	readonly structures: PortableStructuresEmitInput;
	readonly query: PortableQueryEmitInput;
	readonly project: ProjectionEmitInput;
}

export interface PortableTables {
	readonly read: PortableReadTable;
	readonly build: PortableBuildTable;
}

export const portableModuleInputsOf = async (grammar: string, outDir: string, semmetreeDir: string, { read, build }: PortableTables, imports: { readonly paths: string; readonly is: string }): Promise<PortableModuleInputs> => {
	const { hoisted, querySlots, ...facts } = await slotFactsOf(grammar, outDir, semmetreeDir);
	const slots: PortableReadInput = { hoisted, querySlots, slots: build.slots ?? {} };
	const { fixedText } = read;
	const entries = Object.fromEntries(Object.entries(read.entries).map(([kind, all]) => [Number(kind), slotClaimsOf(readableEntries(all))]));
	const idPaths = Object.fromEntries(
		Object.keys(read.entries).flatMap((kind) => {
			const path = idPathOf(read, Number(kind));
			return path === undefined ? [] : [[Number(kind), path] as const];
		})
	);
	const paths = guardedPathsOf(read, claimedTextsOf(build));
	const vocabulary = await readVocabulary(VOCABULARY_DIR);
	const composed = vocabulary.composedAs(compositionOf(grammar));
	const { aliases } = composed;
	const stepped = steppedGuardsOf(steppedKindsOf(composed, build));
	const kinds = [...vocabulary.kinds.keys()];
	const unread = contractTreePaths(vocabulary)
		.filter((path) => !Object.hasOwn(read.paths, path))
		.map((path) => ({ path, namespace: !vocabulary.kinds.has(path), structure: structurePathsAt(path, aliases, kinds), through: readsStating(path, aliases, Object.keys(read.paths)) }));
	return {
		paths: { ...slots, imports: { values: GUARD_VALUES_MODULE }, fixedText, entries },
		is: { ...slots, imports: { values: GUARD_VALUES_MODULE, paths: imports.paths }, paths, texts: textKindsOf(read), stepped, listed: listedModifiersOf(read, stepped) },
		structures: {
			imports: { values: GUARD_VALUES_MODULE },
			paths: Object.entries(read.paths).map(([path, { structurePaths }]) => ({ path, structure: structurePaths })),
			unread,
			stepped
		},
		query: { imports: { is: imports.is, types: '@semmetree/types' }, paths, modifiers: askedPlansOf(read), slotModifiers: read.slotModifiers },
		project: { ...facts, ...slots, imports: { values: VALUES_MODULE, paths: imports.paths }, fixedText, entries, idPaths, ...tableInput(read, querySlots, build), grammar }
	};
};

const tableInput = (read: PortableReadTable, querySlots: SlotTable, table: PortableBuildTable): Pick<ProjectionEmitInput, 'admitsOnlyWhitespace' | 'arms' | 'containers' | 'folds' | 'meaning' | 'tokens' | 'readOnly' | 'contentTokens'> => ({
	arms: armsOf(read, querySlots, table),
	containers: containersOf(querySlots, table),
	folds: table.folds ?? {},
	meaning: Object.fromEntries(Object.entries(table.delimiters ?? {}).flatMap(([kind, held]) => (held.meaning === undefined ? [] : [[Number(kind), held.meaning]]))),
	admitsOnlyWhitespace: table.admitsOnlyWhitespace ?? [],
	tokens: table.tokens ?? {},
	readOnly: Object.fromEntries(Object.entries(table.delimiters ?? {}).flatMap(([kind, held]) => (held.readOnly === undefined ? [] : [[Number(kind), Object.entries(held.readOnly).map(([facet, slots]) => ({ facet, slots, ...(held.spellings?.[facet] === undefined ? {} : { spellings: held.spellings[facet] }) }))]]))),
	contentTokens: Object.fromEntries(Object.entries(table.delimiters ?? {}).flatMap(([kind, held]) => (held.content === undefined ? [] : [[Number(kind), held.content]])))
});
