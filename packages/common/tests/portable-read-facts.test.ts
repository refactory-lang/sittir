import { describe, expect, it } from 'vitest';
import python from '@sittir/python';
import type { PortableBuildTable } from '@sittir/types';
import { createEngine } from '../src/create-engine.ts';
import { sharedEngine } from '../src/testing.ts';
import { classifierOf, factsOf, modifierHolders, modifierHolds, otherTested, portableTextOf, readSlots, slotsOf } from '../src/portable/classify.ts';
import { portableReader, type PortableCarry } from '../src/portable/read.ts';

const engine = await sharedEngine(() => createEngine(python, { api: 'strict' }));
const rows = engine.portable!;
const table = await (await python.load()).portableBuild!();

const readerOf = (built: PortableBuildTable) =>
	portableReader({
		language: python.name,
		kindName: (kind) => engine.trivia.kindName(kind),
		table: built,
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

const withoutFact = (path: string, flag: string): PortableBuildTable => {
	const at = table.paths[path]!;
	return { ...table, paths: { ...table.paths, [path]: { ...at, arms: at.arms.map((arm) => ({ ...arm, facts: (arm.facts ?? []).filter((fact) => fact.modifier !== flag) })) } } };
};

const withoutContainerSlots = <T>(value: T): T => {
	if (Array.isArray(value)) return value.map(withoutContainerSlots) as T;
	if (value === null || typeof value !== 'object') return value;
	return Object.fromEntries(
		Object.entries(value).map(([key, held]) => [key, key === 'within' && Array.isArray(held) ? held.map(({ slots: _, ...container }) => withoutContainerSlots(container)) : withoutContainerSlots(held)])
	) as T;
};

const readOf = (built: PortableBuildTable, source: string): { readonly carries: readonly PortableCarry[]; readonly member: unknown } => {
	const carries: PortableCarry[] = [];
	const file = readerOf(built)(engine.parse(source), (_, carry) => carries.push(carry)) as { readonly statements?: readonly { readonly members?: readonly unknown[] }[] };
	return { carries, member: file.statements?.[0]?.members?.[0] };
};

describe('a fact a container spells on a path that does not declare it', () => {
	const source = 'class A:\n    @override\n    def f(self):\n        pass\n';

	it('leaves the item in the slot the container carries, never dropping the fact', () => {
		const { carries, member } = readOf(withoutFact('declaration.member.method', 'override'), source);
		expect(carries).toEqual([]);
		expect(member).toMatchObject({ $path: 'declaration.member.method', decorators: ['override'] });
		expect(member).not.toHaveProperty('$modifiers');
		expect(member).not.toHaveProperty('$at');
	});

	it('keeps the node whole and names the modifier where no slot carries the item', () => {
		expect(readOf(withoutContainerSlots(withoutFact('declaration.member.method', 'override')), source).carries).toContainEqual({ reason: 'modifiers', modifiers: ['override'] });
	});

	it('carries nothing when the path declares it, and takes the item out of the slot', () => {
		const { carries, member } = readOf(table, source);
		expect(carries).toEqual([]);
		expect(member).toMatchObject({ $modifiers: ['override'], decorators: [] });
	});
});
