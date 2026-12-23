import { describe, expect, it } from 'vitest';
import type { PortableBuildTable } from '@sittir/types';
import rust from '@sittir/rust';
import { createEngine } from '../src/create-engine.ts';
import { portableBuilder } from '../src/portable/build.ts';
import { builtReadsAs, classifierOf, factsOf, modifierHolders, modifierHolds, otherTested, portableTextOf, readSlots, slotsOf } from '../src/portable/classify.ts';
import { portableReader } from '../src/portable/read.ts';
import { sharedEngine } from '../src/testing.ts';

const engine = await sharedEngine(() => createEngine(rust, { api: 'strict' }));
const rows = engine.portable!;

const innerContainerKind = (table: PortableBuildTable): number =>
	Object.values(table.paths)
		.flatMap((row) => row.arms.flatMap((arm) => arm.slots.flatMap((slot) => slot.seats.flatMap((seat) => seat.within ?? []))))
		.find((container) => container.sets?.modifiers.includes('inner') === true)!.sets!.kind;

const holdingItsContainer = (table: PortableBuildTable, INNER_ATTRIBUTE_ITEM = innerContainerKind(table)): PortableBuildTable => ({
	...table,
	paths: Object.fromEntries(
		Object.entries(table.paths).map(([path, row]) => [
			path,
			{
				...row,
				arms: row.arms.map((arm) => ({
					...arm,
					slots: arm.slots.map((slot) => ({
						...slot,
						seats: slot.seats.map((seat) => (seat.within?.some((container) => container.sets?.kind === INNER_ATTRIBUTE_ITEM) === true ? { ...seat, kinds: [...seat.kinds, INNER_ATTRIBUTE_ITEM] } : seat))
					}))
				}))
			}
		])
	)
});

const table = holdingItsContainer(await (await rust.load()).portableBuild!());
const read = portableReader({
	language: rust.name,
	kindName: (kind) => engine.trivia.kindName(kind),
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
const build = portableBuilder({ language: rust.name, table, builders: engine.build, kindName: (kind) => engine.trivia.kindName(kind), readsAs: (path, node) => builtReadsAs(rows, path, node) });

const SOURCE = 'fn f() {\n    #![allow(x)]\n    g();\n}\n';
const statementsOf = (file: unknown): readonly unknown[] => (file as { statements: readonly { statements: readonly unknown[] }[] }).statements[0]!.statements;

describe('a container whose element set holds the container itself', () => {
	it('reads, in a list slot, as its element with the modifier the container sets', () => {
		expect(statementsOf(read(engine.parse(SOURCE)))[0]).toMatchObject({ $path: 'attribute', $modifiers: ['inner'], path: 'allow' });
	});

	it('builds the element back inside the container', () => {
		expect(String(engine.render(build(read(engine.parse(SOURCE)) as never) as never))).toBe(SOURCE);
	});
});
