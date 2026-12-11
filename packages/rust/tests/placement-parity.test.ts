// What each path that places a node a read left with no record under a built
// holder answers: the placed node's kind, text and span, the sides it holds,
// and its holder's render, alone and after its neighbour changes. Each path is
// classified by what it keeps: identity (two placements of one read node under
// distinct holders, or the placed node and an equal-spelling node of another
// read, are one node), occurrence (its sides or its render differ from those
// of a built leaf of the same kind and text placed the same way), both, or
// only its text, kind and span. Whether the placed node $equals the read's is
// recorded apart, as an observation. Object storage is the oracle: its answers
// equal the records', except on a row of only text, kind and span, which
// records place by the leaf's TextRef, giving up its identity and its read's
// coordinate and span (the record-deduplication spec, § Links), and on the
// rows named in EXCEPTIONS, where a comment owned by the replaced value goes
// with it in object storage and stays in records (trivia-ownership design,
// Placement rule: a comment on the replaced value's row is that value's
// trailing, and replacing it takes the comment with it).
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import { coordinateOf, nodeAddressOf } from '@sittir/common/utils';
import rust from '../src/index.ts';

const records = await sharedEngine(() => createEngine(rust));
const objects = await sharedEngine(() => createEngine(rust, { nodeStorage: 'object' }));
type Engine = typeof records;

interface Placed {
	readonly $type: number;
	readonly $equals: (other: unknown) => boolean;
	readonly $text?: () => string;
	readonly $trivia: { leading(): readonly unknown[]; trailing(): readonly unknown[]; inner?(): readonly unknown[] };
}

interface Holder {
	name(): Placed;
	readonly $with: Record<string, (...args: unknown[]) => Holder>;
	readonly $trivia: { leading(...items: unknown[]): unknown };
}

const SOURCES = ['fn /* n */ f /* m */ () /* b */ {}\nfn g() {}\n', 'fn h() {}\nfn g() {}\n', 'fn k() { /* i */ }\nfn g() {}\n'];

interface Observed {
	readonly kind: string;
	readonly kindIsRead: boolean;
	readonly text: string;
	readonly span: string;
	readonly leading: readonly string[];
	readonly trailing: readonly string[];
	readonly inner: readonly string[];
	readonly render: string;
	readonly renderAfterNeighbourChanges: string;
	readonly sidesAfterNeighbourChanges: { readonly leading: readonly string[]; readonly trailing: readonly string[]; readonly inner: readonly string[] };
}

const sidesOf = (rs: Engine, sides: readonly unknown[]): string[] => sides.map((side) => (typeof side === 'number' ? `layout ${rs.trivia.kindName(side as never) ?? 'unnamed'}` : String(side)));

const neighbour = (rs: Engine): unknown => (rs.parse('fn q(a: i32) {}\n').statements()[0] as unknown as { parameters(): unknown }).parameters();

const sidesOfNode = (rs: Engine, node: Placed): { readonly leading: readonly string[]; readonly trailing: readonly string[]; readonly inner: readonly string[] } => ({
	leading: sidesOf(rs, node.$trivia.leading()),
	trailing: sidesOf(rs, node.$trivia.trailing()),
	inner: sidesOf(rs, node.$trivia.inner?.() ?? [])
});

function observe(rs: Engine, placed: Placed, read: Placed, holder: Holder, slot: Slot): Observed {
	const changed = holder.$with.parameters!(neighbour(rs)) as Holder;
	const coordinate = coordinateOf(placed) as { readonly $span: { readonly start: number; readonly end: number } } | undefined;
	return {
		kind: rs.kinds[placed.$type] as string,
		kindIsRead: placed.$type === read.$type,
		text: placed.$text?.() ?? rs.render(placed as never).toString(),
		span: coordinate === undefined ? 'none' : `${coordinate.$span.start}..${coordinate.$span.end}`,
		leading: sidesOf(rs, placed.$trivia.leading()),
		trailing: sidesOf(rs, placed.$trivia.trailing()),
		inner: sidesOf(rs, placed.$trivia.inner?.() ?? []),
		render: rs.render(holder as never).toString(),
		renderAfterNeighbourChanges: rs.render(changed as never).toString(),
		sidesAfterNeighbourChanges: sidesOfNode(rs, (changed as unknown as Record<Slot, () => Placed>)[slot]())
	};
}

type Slot = 'name' | 'body';

const SLOTS: Readonly<Record<Slot, { readonly what: string; readonly plain: (rs: Engine, read: Placed) => unknown; readonly other: unknown }>> = {
	name: { what: 'a leaf', plain: (rs, read) => rs.build.identifier(read.$text!()), other: undefined },
	body: { what: 'a node with a record', plain: (rs) => rs.build.block(), other: undefined }
};

const hollow = (rs: Engine, slot: Slot, value: unknown): Holder => {
	const b = rs.build;
	return b.functionItem({ name: slot === 'name' ? (value as never) : b.identifier('z'), parameters: b.parameters(), body: slot === 'body' ? (value as never) : b.block() }) as unknown as Holder;
};

const otherSlot = (slot: Slot): Slot => (slot === 'name' ? 'body' : 'name');

interface Path {
	readonly name: string;
	readonly place: (rs: Engine, slot: Slot, value: unknown, readHolder: Holder, otherHolder: Holder) => Holder;
}

const fresh = (rs: Engine, slot: Slot): unknown => (slot === 'name' ? rs.build.identifier('w') : rs.build.block({ statements: [rs.build.expressionStatement(rs.build.identifier('w'))] }));

const PATHS: readonly Path[] = [
	{ name: 'a builder is given the read node', place: (rs, slot, value) => hollow(rs, slot, value) },
	{ name: '$with sets the slot of a built holder to the read node', place: (rs, slot, value) => hollow(rs, slot, fresh(rs, slot)).$with[slot]!(value) },
	{ name: '$with sets the slot of a read holder to the read node', place: (_, slot, value, __, other) => other.$with[slot]!(value) },
	{ name: '$with of another slot carries the read holder`s node', place: (rs, slot, _, readHolder) => readHolder.$with[otherSlot(slot)]!(fresh(rs, otherSlot(slot))) },
	{ name: '$with of another slot copies the built holder`s node', place: (rs, slot, value) => hollow(rs, slot, value).$with[otherSlot(slot)]!(fresh(rs, otherSlot(slot))) },
	{
		name: 'a side written on the built holder rebuilds it',
		place: (rs, slot, value) => {
			const holder = hollow(rs, slot, value);
			const comment = rs.build.blockComment(rs.build.blockCommentRegular(' c '));
			const written = holder.$trivia.leading(comment) as Holder | undefined;
			return written !== undefined && 'name' in written ? written : holder;
		}
	}
];

const rowKey = (source: string, slot: Slot, path: Path): string => `${JSON.stringify(source)} ${SLOTS[slot].what} ${path.name}`;

const TEXT_ONLY = 'text, kind and span only';

const oracleOf = (row: unknown, recorded: unknown): unknown => {
	if ((recorded as { readonly classified: string }).classified !== TEXT_ONLY) return row;
	const { observed } = row as { readonly observed: Observed };
	return { ...observed, span: undefined };
};

const CARRIES = PATHS.find((path) => path.name.includes('carries'))!;
const EXCEPTIONS: readonly string[] = (['name', 'body'] as const).map((slot) => rowKey(SOURCES[0]!, slot, CARRIES));

function rowsOf(rs: Engine): { readonly rows: Record<string, unknown>; readonly equals: Record<string, boolean> } {
	const rows: Record<string, unknown> = {};
	const equals: Record<string, boolean> = {};
	for (const source of SOURCES) {
		const parsed = rs.parse(source);
		const readHolder = parsed.statements()[0] as unknown as Holder;
		const otherHolder = parsed.statements()[1] as unknown as Holder;
		for (const slot of ['name', 'body'] as const) {
			const read = (readHolder as unknown as Record<Slot, () => Placed>)[slot]();
			for (const path of PATHS) {
				const carried = path.name.includes('carries');
				const placed = path.place(rs, slot, read, readHolder, otherHolder);
				const observed = observe(rs, (placed as unknown as Record<Slot, () => Placed>)[slot](), read, placed, slot);
				const plain = SLOTS[slot].plain(rs, read);
				const control = carried ? readHolder.$with[slot]!(plain).$with[otherSlot(slot)]!(fresh(rs, otherSlot(slot))) : path.place(rs, slot, plain, readHolder, otherHolder);
				const built = observe(rs, (control as unknown as Record<Slot, () => Placed>)[slot](), plain as Placed, control, slot);
				const occurrence = observed.leading.join() !== built.leading.join() || observed.trailing.join() !== built.trailing.join() || observed.inner.join() !== built.inner.join() || JSON.stringify(observed.sidesAfterNeighbourChanges) !== JSON.stringify(built.sidesAfterNeighbourChanges) || observed.render !== built.render || observed.renderAfterNeighbourChanges !== built.renderAfterNeighbourChanges;
				const slotOf = (holder: Holder): Placed => (holder as unknown as Record<Slot, () => Placed>)[slot]();
				const again = slotOf(path.place(rs, slot, read, readHolder, otherHolder));
				const spelled = slotOf(rs.parse(source).statements()[0] as unknown as Holder);
				const addressOf = (node: Placed): string | undefined => {
					const address = nodeAddressOf(node as never);
					return address === undefined ? undefined : JSON.stringify(address);
				};
				const identity = {
					twoPlacementsAreOneNode: slotOf(placed).$equals(again),
					equalSpellingFromAnotherReadIsOneNode: slotOf(placed).$equals(spelled),
					queryAddress: addressOf(slotOf(placed)) !== undefined,
					twoPlacementsShareAnAddress: addressOf(slotOf(placed)) !== undefined && addressOf(slotOf(placed)) === addressOf(again),
					equalSpellingFromAnotherReadSharesAnAddress: addressOf(slotOf(placed)) !== undefined && addressOf(slotOf(placed)) === addressOf(spelled)
				};
				const keepsIdentity = identity.twoPlacementsAreOneNode || identity.equalSpellingFromAnotherReadIsOneNode || identity.twoPlacementsShareAnAddress || identity.equalSpellingFromAnotherReadSharesAnAddress;
				const key = rowKey(source, slot, path);
				rows[key] = { observed, identity, classified: keepsIdentity ? (occurrence ? 'identity and occurrence' : 'identity') : occurrence ? 'occurrence' : TEXT_ONLY };
				equals[key] = (placed as unknown as Record<Slot, () => Placed>)[slot]().$equals(read);
			}
		}
	}
	return { rows, equals };
}

describe('a read node placed under a built holder', () => {
	it('answers on each path as recorded, and object storage answers alike', async () => {
		const held = rowsOf(records);
		await expect(JSON.stringify(held.rows, null, '\t')).toMatchFileSnapshot('./__snapshots__/placement-parity.json');
		const alike = rowsOf(objects).rows;
		const parted = Object.keys(held.rows).filter((key) => JSON.stringify(oracleOf(held.rows[key], held.rows[key])) !== JSON.stringify(oracleOf(alike[key], held.rows[key])));
		expect(Object.keys(alike)).toEqual(Object.keys(held.rows));
		expect(parted).toEqual(EXCEPTIONS);
		await expect(JSON.stringify(Object.fromEntries(parted.map((key) => [key, { records: held.rows[key], objects: alike[key] }])), null, '\t')).toMatchFileSnapshot('./__snapshots__/placement-exceptions.json');
	});

	it('keeps the read kind on every path', () => {
		for (const [path, row] of Object.entries(rowsOf(records).rows)) expect((row as { observed: Observed }).observed.kindIsRead, path).toBe(true);
	});

	it('records whether the placed node equals the read node, as an observation', async () => {
		const held = rowsOf(records);
		await expect(JSON.stringify(held.equals, null, '\t')).toMatchFileSnapshot('./__snapshots__/placement-equals-observed.json');
	});
});
