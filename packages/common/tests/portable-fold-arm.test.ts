import { describe, expect, it } from 'vitest';
import type { PortableBuildTable } from '@sittir/types';
import python from '@sittir/python';
import { createEngine } from '../src/create-engine.ts';
import { classifierOf, factsOf, modifierHolders, modifierHolds, otherTested, portableTextOf, readSlots, slotsOf } from '../src/portable/classify.ts';
import { portableReader } from '../src/portable/read.ts';
import { sharedEngine } from '../src/testing.ts';

const engine = await sharedEngine(() => createEngine(python, { api: 'strict' }));
const rows = engine.portable!;
const PATH = 'expression.lambda';
const built = await (await python.load()).portableBuild!();

const ownArmMissing = (table: PortableBuildTable): PortableBuildTable => {
	const row = table.paths[PATH]!;
	const display = Number(Object.keys(table.folds!).find((kind) => row.arms.some((arm) => arm.kind === Number(kind)))!);
	return {
		...table,
		paths: {
			...table.paths,
			[PATH]: {
				...row,
				arms: row.arms.map((arm) =>
					arm.kind === display ? { ...arm, slots: arm.slots.map((slot) => (slot.name === 'parameters' ? { ...slot, seats: slot.seats.filter((seat) => seat.within === undefined) } : slot)) } : arm
				)
			}
		}
	};
};

const readerOf = (table: PortableBuildTable) =>
	portableReader({
		language: python.name,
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

const SOURCE = 'f = lambda a: a\n';
const lambdaOf = (file: unknown): unknown => (file as { statements: readonly { value: unknown }[] }).statements[0]!.value;

describe("a node its own arm misses reads by its fold's other arm", () => {
	it("reads a parameter list its own arm's seats don't hold through the other arm's container", () => {
		expect(lambdaOf(readerOf(ownArmMissing(built))(engine.parse(SOURCE)))).toEqual(lambdaOf(readerOf(built)(engine.parse(SOURCE))));
	});
});
