import { describe, expect, it } from 'vitest';
import type { PortableBuildTable, PortableSlotRoute } from '@sittir/types';
import rust from '@sittir/rust';
import { createEngine } from '../src/create-engine.ts';
import { portableBuilder } from '../src/portable/build.ts';
import { builtReadsAs, classifierOf, factsOf, modifierHolders, modifierHolds, otherTested, portableTextOf, readSlots, slotsOf } from '../src/portable/classify.ts';
import { portableReader } from '../src/portable/read.ts';
import { sharedEngine } from '../src/testing.ts';

const engine = await sharedEngine(() => createEngine(rust, { api: 'strict' }));
const rows = engine.portable!;

const PATH = 'declaration.type.type_alias.associated';

const undeclared = ({ name, steps, multiple, seats }: PortableSlotRoute): PortableSlotRoute => ({ name, steps, multiple, seats });

const withUndeclaredBounds = (table: PortableBuildTable): PortableBuildTable => {
	const row = table.paths[PATH]!;
	const arms = row.arms.map((arm) => ({ ...arm, slots: arm.slots.map((route) => (route.name === 'bounds' ? undeclared(route) : route)) }));
	return { ...table, paths: { ...table.paths, [PATH]: { ...row, arms } } };
};

const runtimeOf = (table: PortableBuildTable) => ({
	read: portableReader({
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
	}),
	build: portableBuilder({
		language: rust.name,
		table,
		builders: engine.build,
		kindName: (kind) => engine.trivia.kindName(kind),
		readsAs: (path, node) => builtReadsAs(rows, path, node)
	})
});

const joinedTable = await (await rust.load()).portableBuild!();
const { read, build } = runtimeOf(joinedTable);

const BOTH = 'trait T {\n    type Item: Debug where Self: Sized;\n}\n';
const BOUND = 'trait T {\n    type Item: Debug;\n}\n';
const PREDICATE = 'trait T {\n    type Item where Self: Sized;\n}\n';
const predicate = { $path: 'element.predicate', bounded: 'Self', bounds: ['Sized'] };
const memberOf = (file: unknown): Record<string, unknown> => (file as { statements: readonly { members: readonly Record<string, unknown>[] }[] }).statements[0]!.members[0]!;
const rendered = (structure: unknown): string => String(engine.render(build(structure as never) as never));

describe('a list slot whose routes reach two grammar slots', () => {
	it("reads every route's items into the one list, in stated order", () => {
		expect(memberOf(read(engine.parse(BOTH)))).toMatchObject({ $path: PATH, bounds: ['Debug', predicate] });
		expect(memberOf(read(engine.parse(BOUND)))).toMatchObject({ $path: PATH, bounds: ['Debug'] });
		expect(memberOf(read(engine.parse(PREDICATE)))).toMatchObject({ $path: PATH, bounds: [predicate] });
	});

	it('builds each item back through the route whose seat holds its kind', () => {
		for (const source of [BOTH, BOUND, PREDICATE]) expect(rendered(read(engine.parse(source)))).toBe(source);
	});

	it('joins routes whose slot declares no list arity where each reads a list', () => {
		const undeclaredRead = runtimeOf(withUndeclaredBounds(joinedTable)).read;
		expect(memberOf(undeclaredRead(engine.parse(BOTH)))).toMatchObject({ $path: PATH, bounds: ['Debug', predicate] });
	});

	it('places an item stated out of order where its kind sits, so it reads back in stated order', () => {
		const file = read(engine.parse(BOTH)) as { statements: { members: Record<string, unknown>[] }[] };
		const member = file.statements[0]!.members[0]!;
		member.bounds = [predicate, 'Debug'];
		expect(rendered(file)).toBe(BOTH);
	});
});
