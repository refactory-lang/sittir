import { describe, expect, it } from 'vitest';
import python from '@sittir/python';
import type { PortableBuildTable, PortableSeat, PortableSlotRoute } from '@sittir/types';
import { createEngine } from '../src/create-engine.ts';
import { portableBuilder } from '../src/portable/build.ts';
import { builtReadsAs, classifierOf, factsOf, flagHolders, flagHolds, otherTested, portableTextOf, readSlots, slotsOf } from '../src/portable/classify.ts';
import { portableReader } from '../src/portable/read.ts';
import { sharedEngine } from '../src/testing.ts';

const engine = await sharedEngine(() => createEngine(python, { api: 'strict' }));
const rows = engine.portable!;
const table = await (await python.load()).portableBuild!();

const PATH = 'pattern.struct';
const LIST = 'listPatternCasePatterns';
const KEYWORD = python.kinds.KeywordPattern;
const [arm] = table.paths[PATH]!.arms;
const whole = arm!.slots.find((slot) => slot.name === 'fields')!;
const itemSeats = whole.seats.flatMap((seat): PortableSeat[] => {
	const [list, ...within] = seat.within ?? [];
	return list?.builder === LIST && within.length > 0 ? [{ ...seat, within }] : [];
});
const seatedKinds = (seats: readonly PortableSeat[]): number[] => seats.flatMap((seat) => seat.kinds);
const holding = (keep: (kind: number) => boolean): readonly PortableSeat[] =>
	itemSeats.flatMap((seat) => {
		const kinds = seat.kinds.filter(keep);
		return kinds.length === 0 ? [] : [{ ...seat, kinds }];
	});
const itemRoute = (name: string, seats: readonly PortableSeat[]): PortableSlotRoute => ({
	...whole,
	name,
	steps: [{ ...whole.steps[0]!, builder: LIST }, { key: 'items' }],
	list: true,
	seats,
	reads: seatedKinds(seats)
});
const positional = holding((kind) => kind !== KEYWORD);
const keyword = holding((kind) => kind === KEYWORD);
const split: PortableBuildTable = {
	...table,
	paths: {
		...table.paths,
		[PATH]: {
			...table.paths[PATH]!,
			arms: [{ ...arm!, slots: [...arm!.slots.filter((slot) => slot !== whole), itemRoute('arguments', positional), itemRoute('fields', keyword)] }]
		}
	}
};

const read = portableReader({
	table: split,
	classify: classifierOf(rows),
	factsOf: (node, container) => factsOf(rows, node, container),
	flagHolds: (value, flag) => flagHolds(rows, value, flag),
	flagsOf: (kind) => Object.keys(rows.flags[kind] ?? {}),
	textOf: (value) => portableTextOf(rows, value),
	slotsOf: (node) => slotsOf(rows, node),
	readSlots: (node, path, flags) => readSlots(rows, node, path, flags),
	otherTested: (node, path) => otherTested(rows, node, path),
	flagHolders: (node, flags) => flagHolders(rows, node, flags)
});
const build = portableBuilder({
	language: python.name,
	table: split,
	builders: engine.build,
	kindName: (kind) => engine.trivia.kindName(kind),
	readsAs: (path, node) => builtReadsAs(rows, path, node)
});

const SOURCE = 'match p:\n    case Point(1, x=2):\n        pass\n';
const integer = (n: number) => ({ $path: 'literal.number.integer', $value: n });
const patternOf = (statements: unknown): unknown => ((statements as { statements: readonly { arms: readonly { pattern: unknown }[] }[] }).statements[0]!.arms[0]!.pattern);

describe('two routes that split one list by the kind each item seats', () => {
	it('read each item into the route whose kinds its seat holds, in the list order', () => {
		expect(patternOf(read(engine.parse(SOURCE)))).toMatchObject({
			$path: PATH,
			arguments: [integer(1)],
			fields: [{ $path: 'pattern.struct.field', name: 'x', pattern: integer(2) }]
		});
	});

	it('build the items back into the one list, the earlier route first', () => {
		expect(String(engine.render(build(read(engine.parse(SOURCE)) as never) as never))).toBe(SOURCE);
	});
});
