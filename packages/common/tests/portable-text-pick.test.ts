import { describe, expect, it } from 'vitest';
import type { PortableBuildArm, PortableBuildTable, PortableSlotRoute } from '@sittir/types';
import python from '@sittir/python';
import { createEngine } from '../src/create-engine.ts';
import { portableBuilder } from '../src/portable/build.ts';
import { classifierOf, factsOf, modifierHolders, modifierHolds, otherTested, portableTextOf, readSlots, slotsOf } from '../src/portable/classify.ts';
import { portableReader } from '../src/portable/read.ts';
import { armsHeld } from '../src/portable/facts.ts';
import { sharedEngine } from '../src/testing.ts';

const METHOD = 1;
const IDENTIFIER = 2;
const name: PortableSlotRoute = { name: 'name', steps: [{ key: 'name' }], multiple: false, seats: [{ at: [METHOD, 'name'], kinds: [IDENTIFIER], leaf: 'identifier' }] };
const arm = (builder: string, when: PortableBuildArm['when']): PortableBuildArm => ({ kind: METHOD, builder, when, slots: [name], presets: [], modifiers: {} });
const table: PortableBuildTable = {
	builders: { special: 'config', method: 'config', identifier: 'text' },
	paths: {
		'declaration.method': { root: true, arms: [arm('special', [{ slot: 'name', texts: ['init', 'new'] }]), arm('method', [])] },
		identifier: { root: true, arms: [{ kind: IDENTIFIER, builder: 'identifier', when: [], slots: [], presets: [], modifiers: {} }] }
	}
};
const built = portableBuilder({
	language: 'g',
	table,
	builders: new Proxy({}, { get: (_, builder) => (input: unknown) => ({ [builder as string]: input }) }),
	kindName: () => undefined,
	readsAs: () => false
});

describe('an arm picked by the texts of a slot', () => {
	it.each(['init', 'new'])('takes %s given as text or as an identifier structure', (value) => {
		for (const given of [value, { $path: 'identifier', $value: value }]) expect(built({ $path: 'declaration.method', name: given })).toHaveProperty('special');
	});

	it('leaves any other name to the arm after it', () => {
		for (const given of ['len', { $path: 'identifier', $value: 'len' }]) expect(built({ $path: 'declaration.method', name: given })).toHaveProperty('method');
	});
});

const engine = await sharedEngine(() => createEngine(python, { api: 'strict' }));
const rows = engine.portable!;
const committed = await (await python.load()).portableBuild!();
const PATH = 'declaration.member.method';
const [method] = committed.paths[PATH]!.arms;
const picking: PortableBuildTable = {
	...committed,
	paths: {
		...committed.paths,
		[PATH]: { ...committed.paths[PATH]!, arms: [{ ...method!, when: [{ slot: 'name', texts: ['pick'] }, ...method!.when] }, { ...method!, slots: method!.slots.filter((slot) => slot.name !== 'returnType') }] }
	}
};
const read = portableReader({
	language: python.name,
	table: picking,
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

describe('the portable read of arms one of which is picked by the texts of a slot', () => {
	it('reads each node through its own arm alone', () => {
		const file = read(engine.parse('class C:\n    def pick(self) -> int:\n        pass\n    def other(self) -> int:\n        pass\n')) as { statements: { members: unknown[] }[] };
		const [picked, other] = file.statements[0]!.members;
		expect(picked).toMatchObject({ $path: PATH, name: 'pick', returnType: expect.anything() });
		expect(other).not.toMatchObject({ $path: PATH, returnType: expect.anything() });
	});
});

describe('arms that are every one picked by a text', () => {
	it('are still told apart by their tests', () => {
		const [first, second] = [arm('special', [{ slot: 'name', texts: ['new'] }]), arm('method', [{ slot: 'name', texts: ['len'] }])];
		expect(armsHeld([first, second], (_arm, pick) => pick.texts.includes('len'))).toEqual([second]);
	});
});
