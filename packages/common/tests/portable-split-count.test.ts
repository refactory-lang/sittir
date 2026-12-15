import { describe, expect, it } from 'vitest';
import type { PortableBuildTable, PortableSlotRoute } from '@sittir/types';
import rust from '@sittir/rust';
import { createEngine } from '../src/create-engine.ts';
import { portableBuilder } from '../src/portable/build.ts';
import { builtReadsAs, classifierOf, factsOf, flagHolders, flagHolds, otherTested, portableTextOf, readSlots, slotsOf } from '../src/portable/classify.ts';
import { portableReader } from '../src/portable/read.ts';
import { sharedEngine } from '../src/testing.ts';

const engine = await sharedEngine(() => createEngine(rust, { api: 'strict' }));
const rows = engine.portable!;

const PATH = 'declaration.type.type_alias';

const withSplitBounds = (table: PortableBuildTable): PortableBuildTable => {
	const [predicates] = table.paths['clause.where']!.arms[0]!.slots;
	const seat = predicates!.seats.find((candidate) => candidate.many === true)!;
	const bounds = (key: string, split?: string): PortableSlotRoute => ({
		name: 'bounds',
		steps: [{ key, builder: 'whereClause', optional: true }, { ...predicates!.steps[0]!, builder: 'wherePredicates' }, { key: 'items' }],
		multiple: false,
		list: true,
		seats: [{ at: seat.at, kinds: seat.kinds, many: true }],
		...(split === undefined ? {} : { split })
	});
	const row = table.paths[PATH]!;
	const arms = row.arms.map((arm) => ({
		...arm,
		slots: arm.slots.map((route) => (route.name === 'whereClause' ? bounds('whereClause') : route.name === 'trailingWhereClause' ? bounds('trailingWhereClause', 'split') : route))
	}));
	return { ...table, paths: { ...table.paths, [PATH]: { ...row, arms } } };
};

const table = withSplitBounds(await (await rust.load()).portableBuild!());
const read = portableReader({
	language: rust.name,
	kindName: (kind) => engine.trivia.kindName(kind),
	table,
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
	language: rust.name,
	table,
	builders: engine.build,
	kindName: (kind) => engine.trivia.kindName(kind),
	readsAs: (path, node) => builtReadsAs(rows, path, node)
});

const source = (alias: string): string => `impl T for S {\n    ${alias}\n}\n`;
const BOTH = source('type A<U> where U: C = B<U> where U: D;');
const LEADING = source('type A<U> where U: C = B<U>;');
const TRAILING = source('type A<U> = B<U> where U: D;');
const C = { $path: 'clause.where.predicate', left: 'U', bounds: ['C'] };
const D = { $path: 'clause.where.predicate', left: 'U', bounds: ['D'] };
type File = { statements: { members: Record<string, unknown>[] }[] };
const memberOf = (file: unknown): Record<string, unknown> => (file as File).statements[0]!.members[0]!;
const rendered = (structure: unknown): string => String(engine.render(build(structure as never) as never));
const withMember = (text: string, change: (member: Record<string, unknown>) => void): unknown => {
	const file = read(engine.parse(text)) as File;
	change(file.statements[0]!.members[0]!);
	return file;
};

describe("a list slot split by its holder's count", () => {
	it('reads the count of the items before the second place, only when an item follows it', () => {
		expect(memberOf(read(engine.parse(BOTH)))).toMatchObject({ $path: PATH, bounds: [C, D], split: 1 });
		expect(memberOf(read(engine.parse(TRAILING)))).toMatchObject({ $path: PATH, bounds: [D], split: 0 });
		const leading = memberOf(read(engine.parse(LEADING)));
		expect(leading).toMatchObject({ $path: PATH, bounds: [C] });
		expect(leading).not.toHaveProperty('split');
	});

	it('builds each item back at its own place', () => {
		for (const text of [BOTH, LEADING, TRAILING]) expect(rendered(read(engine.parse(text)))).toBe(text);
	});

	it('builds every item at the first place when the count is absent', () => {
		expect(rendered(withMember(BOTH, (member) => delete member.split))).toBe(source('type A<U> where U: C, U: D = B<U>;'));
	});

	it('refuses a count past the end of the list', () => {
		expect(() => rendered(withMember(BOTH, (member) => (member.split = 3)))).toThrow(/declaration\.type\.type_alias's split 3 counts no place in bounds, which holds 2 items/);
	});
});
