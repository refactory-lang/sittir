import { describe, expect, it } from 'vitest';
import type { PortableSlotRoute } from '@semmetree/model/portable-table';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import { projectThroughPin, readArm } from './support.ts';

const [CALL, MEMBER, WORD, TYPES] = [8, 9, 10, 11];

const callee: PortableSlotRoute = { name: 'callee', steps: [{ key: 'callee' }], multiple: false, list: false, seats: [{ at: [CALL, 'callee'], kinds: [MEMBER] }] };
const typeArgument: PortableSlotRoute = {
	name: 'typeArgument',
	steps: [{ key: 'callee', builder: 'member' }, { key: 'type', optional: true }],
	multiple: false,
	list: false,
	seats: [{ at: [MEMBER, 'type'], kinds: [TYPES] }]
};
const object: PortableSlotRoute = { name: 'object', steps: [{ key: 'object' }], multiple: false, list: false, seats: [{ at: [MEMBER, 'object'], kinds: [WORD] }] };

const projected = (...slots: readonly PortableSlotRoute[]) =>
	projectThroughPin({
		root: CALL,
		arms: [readArm(CALL, slots), { ...readArm(MEMBER, [object]), path: 'expression.member' }],
		querySlots: { [CALL]: [['callee', 0, undefined, '_callee']], [MEMBER]: [['object', 0, undefined, '_object'], ['type', 1, undefined, '_type']] },
		slots: { [CALL]: { callee: { number: 0, kinds: [MEMBER] } }, [MEMBER]: { object: { number: 0, kinds: [WORD] }, type: { number: 1, kinds: [TYPES] } } }
	});

const unreadChecks = (text: string): readonly string[] => [...text.matchAll(/const unread = [^;]*;/g)].flatMap(([check]) => [...check.matchAll(/\? '(\w+)'/g)].map(([, slot]) => slot!));

describe.skipIf(!isBootstrapped(bootstrapDir()))("a node's slot that its holder reads as a slot of its own", () => {
	it('is no reason to keep the node whole in that holder, though the way there names no kind, since the slot there holds only one', () => {
		const { text, diagnostics } = projected(callee, typeArgument);
		expect(diagnostics).toEqual([]);
		expect(unreadChecks(text!)).toEqual([]);
		expect(text).toContain("{ reason: 'unread', slot: 'type' }");
	}, 150_000);

	it('keeps it whole in a holder that has no such slot', () => {
		const { text } = projected(callee);
		expect(unreadChecks(text!)).toEqual(['type']);
	}, 150_000);
});
