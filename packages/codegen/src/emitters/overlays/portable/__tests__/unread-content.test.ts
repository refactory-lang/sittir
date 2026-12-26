import { describe, expect, it } from 'vitest';
import type { PortableBuildArm, PortableHeldSlot } from '@sittir/model/portable-table';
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

describe('what a slot holds by the name of a copy', () => {
	const [OWNER, LIST, COPY, ITEMS, RECEIVER] = [1, 2, 3, 4, 5];
	const owner = { ...arm, kind: OWNER, builder: 'owner', slots: [{ name: 'parameters', steps: [{ key: 'parameters' }, { key: 'elements', kinds: [ITEMS] }], seats: [{ kinds: [ITEMS] }] }] } as unknown as PortableBuildArm;
	const unreadWith = (parameters: PortableHeldSlot) =>
		seatReadsOf({
			folds: { [LIST]: [COPY] },
			arms: [owner],
			...slotFactsOf({ [OWNER]: { parameters }, [LIST]: { elements: { kinds: [ITEMS, RECEIVER], number: 0 } }, [COPY]: { elements: { kinds: [ITEMS], number: 0 } } }),
			claimsOf: () => [],
			tellsText: () => true,
			readWhole: () => false
		}).unreadInArm(PATH, owner);
	const receiver = { accessor: 'elements', within: [{ kind: RECEIVER }] };

	it('checks for what the kind holds where the kind itself stands', () => {
		expect(unreadWith({ kinds: [LIST], number: 0 })).toEqual([{ accessor: 'parameters', within: [{ kind: LIST, checks: [receiver] }] }]);
	});

	it('checks for nothing the copy leaves out where the kind only names that copy', () => {
		expect(unreadWith({ kinds: [LIST, COPY], number: 0, shows: { [LIST]: COPY } })).toEqual([]);
	});
});
