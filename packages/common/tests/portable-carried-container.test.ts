import { describe, expect, it } from 'vitest';
import typescript from '@sittir/typescript';
import type { PortableBuildTable } from '@sittir/types';
import { createEngine } from '../src/create-engine.ts';
import { classifierOf, factsOf, modifierHolders, modifierHolds, otherTested, portableTextOf, readSlots, slotsOf } from '../src/portable/classify.ts';
import { portableReader, type PortableCarry } from '../src/portable/read.ts';
import { sharedEngine } from '../src/testing.ts';

const engine = await sharedEngine(() => createEngine(typescript, { api: 'strict' }));
const rows = engine.portable!;
const committed = await (await typescript.load()).portableBuild!();
const PATH = 'declaration.member.method';
const unreadReturnType: PortableBuildTable = {
	...committed,
	paths: { ...committed.paths, [PATH]: { ...committed.paths[PATH]!, arms: committed.paths[PATH]!.arms.map((arm) => ({ ...arm, slots: arm.slots.filter((slot) => slot.name !== 'returnType') })) } }
};
const read = portableReader({
	language: typescript.name,
	table: unreadReturnType,
	kindName: (kind) => engine.trivia.kindName(kind),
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

const carriedFrom = (source: string): { readonly text: string; readonly carry: PortableCarry }[] => {
	const carries: { readonly text: string; readonly carry: PortableCarry }[] = [];
	read(engine.parse(source), (node, carry) => carries.push({ text: String(engine.render(node as never)), carry }));
	return carries;
};

describe('a node the read carries from inside a container', () => {
	it('carries the container where the container holds something beside the node', () => {
		expect(carriedFrom('class C {\n  @dec\n  m(): T {}\n}\n')).toEqual([{ text: expect.stringContaining('@dec'), carry: { reason: 'unread', slot: 'returnType' } }]);
	});

	it('carries the node itself where its container holds nothing else', () => {
		expect(carriedFrom('class C {\n  m(): T {}\n}\n')).toEqual([{ text: 'm(): T {}', carry: { reason: 'unread', slot: 'returnType' } }]);
	});
});

describe('a read of a node by itself, after its file was read', () => {
	it('returns the node, as a reader that never read the file does', () => {
		const root = engine.parse('class C {\n  @dec\n  m() { return 1 }\n}\n') as any;
		const method = () => root.statements()[0].body()[0].methodDefinition();
		const alone = read(method());
		read(root);
		expect(read(method())).toEqual(alone);
	});
});
