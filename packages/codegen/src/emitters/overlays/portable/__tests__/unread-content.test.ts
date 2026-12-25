import { describe, expect, it } from 'vitest';
import type { PortableBuildArm } from '@sittir/model/portable-table';
import { seatReadsOf, slotFactsOf, type SlotCondition } from '@sittir/model/portable-unread';

const [METHOD, BLOCK, PARAMETERS] = [1, 2, 3];
const PATH = 'declaration.method';
const SLOTS = { slots: { [METHOD]: 0 } } as const;
const arm = {
	kind: METHOD,
	builder: 'method',
	when: [],
	slots: [{ name: 'body', steps: [{ key: 'body' }], seats: [{ kinds: [PARAMETERS] }], reads: [PARAMETERS] }],
	presets: [],
	modifiers: {}
} as unknown as PortableBuildArm;

const unreadUnder = (plan: SlotCondition['plan']) =>
	seatReadsOf({
		folds: {},
		arms: [arm],
		...slotFactsOf({ [METHOD]: { body: { kinds: [BLOCK], number: 0 } } } as Parameters<typeof slotFactsOf>[0]),
		claimsOf: (kind) => (kind === METHOD ? [{ path: PATH, test: [{ via: [], plan }], refinedBy: [] }] : []),
		tellsText: () => true,
		readWhole: () => false
	}).unreadInArm(PATH, arm);

describe('what a claim tells about content no slot takes', () => {
	const lost = [{ accessor: 'body', within: [{ kind: BLOCK }] }];

	it('checks a slot whose content no route takes', () => {
		expect(unreadUnder({ op: 'present', ...SLOTS })).toEqual(lost);
	});

	it('checks no slot the claim tests to hold nothing', () => {
		expect(unreadUnder({ op: 'absent', ...SLOTS })).toEqual([]);
		expect(unreadUnder({ op: 'not', of: { op: 'present', ...SLOTS } })).toEqual([]);
	});

	it('checks a slot the claim tests not to hold nothing', () => {
		expect(unreadUnder({ op: 'not', of: { op: 'absent', ...SLOTS } })).toEqual(lost);
	});
});
