import { describe, expect, it } from 'vitest';
import { draftArray, DraftList, DraftOrder, UNREAD } from '../src/draft-list.ts';

interface Item {
	readonly id: number;
}

const items = (count: number): Item[] => Array.from({ length: count }, (_, id) => ({ id }));

function open(source: readonly Item[]) {
	const seen = { reads: [] as number[], changes: 0 };
	const list = new DraftList({
		length: source.length,
		read: (original) => {
			seen.reads.push(original);
			return source[original];
		},
		changed: () => {
			seen.changes++;
		}
	});
	const { proxy, revoke } = draftArray(list, {
		expose: (item) => item,
		admit: (value) => {
			if (value === undefined) throw new TypeError('no item');
			return value;
		}
	});
	return { list, seen, revoke, proxy: proxy as Item[] };
}

function picker(seed: number): (below: number) => number {
	let state = seed;
	return (below) => {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return Math.floor((state / 2 ** 32) * below);
	};
}

const sameKeys = (left: object, right: object): void => expect(Object.keys(left)).toEqual(Object.keys(right));

describe("a draft's list", () => {
	it('agrees with an array over 2,000 operations', () => {
		const pick = picker(42);
		const source = items(64);
		const { proxy: draft, list } = open(source);
		const array = [...source];
		const operations: readonly ((target: Item[], at: number, count: number, added: readonly Item[]) => unknown)[] = [
			(target, _at, _count, added) => target.push(...added),
			(target) => target.pop(),
			(target) => target.shift(),
			(target, _at, _count, added) => target.unshift(...added),
			(target, at, count, added) => target.splice(at, count, ...added),
			(target, at) => target.splice(at),
			(target, at) => (target.splice as (...args: unknown[]) => Item[])(at, undefined),
			(target) => (target.splice as () => Item[])(),
			(target, at, _count, added) => {
				target[Math.abs(at) % (target.length + 1)] = added[0] ?? source[0]!;
			},
			(target) => target.reverse() === target,
			(target) => target.sort((a, b) => a.id - b.id) === target,
			(target, at, count) => target.copyWithin(at, count, count + 3) === target,
			(target, at) => target.fill(source[1]!, at, at + 2) === target,
			(target, _at, count) => {
				target.length = Math.max(0, target.length - Math.abs(count));
			},
			(target, at) => {
				const other = Math.abs(at) % Math.max(target.length, 1);
				if (target.length > 1) [target[0], target[other]] = [target[other]!, target[0]!];
			}
		];
		for (let step = 0; step < 2000; step++) {
			const added = Array.from({ length: pick(4) }, () => ({ id: pick(1_000_000) }));
			const at = pick(array.length * 2 + 3) - array.length - 1;
			const count = pick(6) - 1;
			const operation = operations[pick(operations.length)]!;
			expect(operation(draft, at, count, added), `step ${step}`).toEqual(operation(array, at, count, added));
			expect(draft.length === array.length && array.every((item, index) => draft[index] === item), `step ${step}: ${operation}`).toBe(true);
			if (array.length < 8) {
				const more = items(20);
				draft.push(...more);
				array.push(...more);
			}
		}
		expect(Array.from(list.places(), (place) => (place?.original === undefined ? place?.value : source[place.original]))).toEqual(array);
	});

	it('keeps holes where an array keeps them, and reports each as an absent place', () => {
		const { proxy: draft, list } = open(items(3));
		const array = items(3);
		for (const target of [draft, array]) {
			delete target[1];
			target.length = 6;
			target[8] = { id: 9 };
		}
		sameKeys(draft, array);
		expect(1 in draft).toBe(false);
		expect(draft.length).toBe(9);
		expect(draft.splice(0, 4)).toEqual(array.splice(0, 4));
		sameKeys(draft, array);
		for (const target of [draft, array]) target.sort((a, b) => a.id - b.id);
		sameKeys(draft, array);
		for (const target of [draft, array]) target.reverse();
		sameKeys(draft, array);
		expect([...list.places()].filter((place) => place === undefined)).toHaveLength(4);
	});

	it('refuses a length that is no array length', () => {
		const { proxy: draft, seen } = open(items(3));
		expect(() => (draft.length = -1)).toThrow(RangeError);
		expect(() => (draft.length = 1.5)).toThrow(RangeError);
		expect(seen.changes).toBe(0);
	});

	it('reads only the items asked for, and records no change for a call that changes nothing', () => {
		const { proxy: draft, list, seen } = open(items(6400));
		expect(Array.isArray(draft)).toBe(true);
		void draft[5];
		draft.at(-1);
		draft.splice(3, 0);
		draft.push();
		draft.unshift();
		draft.length = 6400;
		expect(seen).toEqual({ reads: [5, 6399], changes: 0 });
		draft.unshift({ id: -1 });
		draft.splice(100, 1);
		for (let at = 0; at < 8; at++) draft[at * 700 + 50] = { id: -2 };
		expect(seen).toEqual({ reads: [5, 6399, 99], changes: 10 });
		expect([...list.places()].filter((place) => place?.value === UNREAD)).toHaveLength(6399 - 8 - 2);
	});

	it('hands on its final order as runs of originals and places, cut only where an item was put in, replaced, or read and not kept, reading nothing', () => {
		const { proxy: draft, list, seen } = open(items(6400));
		const read = [draft[10], draft[20]];
		draft.unshift({ id: -1 });
		draft[3001] = { id: -2 };
		draft.splice(6000, 2);
		seen.reads.length = 0;
		const parts = [...list.parts((value) => value === read[0])];
		expect(seen.reads).toEqual([]);
		expect(parts).toEqual([
			{ original: undefined, value: { id: -1 } },
			{ start: 0, length: 20 },
			{ original: 20, value: { id: 20 } },
			{ start: 21, length: 2979 },
			{ original: undefined, value: { id: -2 } },
			{ start: 3001, length: 2998 },
			{ start: 6001, length: 399 }
		]);
		const unfolded = parts.flatMap((part) => (part !== undefined && 'start' in part ? Array.from({ length: part.length }, (_, at) => part.start + at) : [part?.original ?? part]));
		expect(unfolded).toEqual([...list.places()].map((place) => (place?.original === undefined ? place : place.original)));
	});

	it('hands on a hole as an absent part, and every read item as a place when none is kept', () => {
		const { proxy: draft, list } = open(items(5));
		void draft[1];
		delete draft[3];
		expect([...list.parts(() => false)]).toEqual([{ start: 0, length: 1 }, { original: 1, value: { id: 1 } }, { start: 2, length: 1 }, undefined, { start: 4, length: 1 }]);
		expect([...list.touched()]).toEqual([{ id: 1 }]);
	});

	it('records no change for pop and shift on an empty list', () => {
		const { proxy: draft, seen } = open([]);
		expect([draft.pop(), draft.shift()]).toEqual([undefined, undefined]);
		expect(seen.changes).toBe(0);
	});

	it('answers the methods that copy with ordinary arrays', () => {
		const source = items(4);
		const { proxy: draft } = open(source);
		expect(Object.getPrototypeOf(draft.filter(Boolean))).toBe(Array.prototype);
		expect(draft.map(({ id }) => id)).toEqual([0, 1, 2, 3]);
		expect(draft.concat([source[1]!])).toEqual([...source, source[1]]);
		expect(draft.toReversed()).toEqual(source.toReversed());
		expect([draft.indexOf(source[2]!), draft.includes(source[3]!)]).toEqual([2, true]);
		const [first, ...rest] = draft;
		expect([first, rest]).toEqual([source[0], source.slice(1)]);
		expect(JSON.stringify(draft)).toBe(JSON.stringify(source));
	});

	it('takes items only: no other property, no definition, no freeze, and nothing of a call that names one bad item', () => {
		const { proxy: draft, seen } = open(items(4));
		expect(() => Object.freeze(draft)).toThrow(TypeError);
		expect(() => Object.assign(draft, { other: 1 })).toThrow(TypeError);
		expect(() => Object.defineProperty(draft, '0', { value: 1 })).toThrow(TypeError);
		expect(() => draft.push({ id: 1 }, undefined as never)).toThrow('no item');
		expect(() => (draft as unknown as { move(from: number, to: number): void }).move(0, 1)).toThrow(TypeError);
		expect([draft.length, seen.changes]).toEqual([4, 0]);
	});

	it("has an array's methods: the same on every list, on whatever they are called on, and on nothing without it", () => {
		const [one, two] = [open(items(3)).proxy, open(items(3)).proxy];
		const moving = ['push', 'pop', 'shift', 'unshift', 'splice', 'reverse', 'sort'] as const;
		for (const name of moving) {
			const method = one[name] as (...args: unknown[]) => unknown;
			expect(method, name).toBe(two[name]);
			expect(() => method(), name).toThrow(TypeError);
		}
		const { push, splice, reverse } = one;
		expect(push.call(two, { id: 7 })).toBe(4);
		expect([one.length, two.at(-1)]).toEqual([3, { id: 7 }]);
		const plain = items(3);
		expect(push.call(plain, { id: 8 })).toBe(4);
		expect(splice.call(plain, 0, 1)).toEqual([{ id: 0 }]);
		expect(reverse.call(plain)).toBe(plain);
		expect(plain.map(({ id }) => id)).toEqual([8, 2, 1]);
	});

	it('is refused once revoked, and so is every method taken from it', () => {
		const { proxy: draft, revoke } = open(items(4));
		const { push, pop, splice, reverse, sort } = draft;
		revoke();
		expect(() => draft[0]).toThrow(TypeError);
		for (const method of [push, pop, splice, reverse, sort] as readonly ((...args: unknown[]) => unknown)[]) {
			expect(() => method(), method.name).toThrow(TypeError);
			expect(() => method.call(draft), method.name).toThrow(TypeError);
		}
	});
});

describe('the order of a list', () => {
	it('joins ranges that meet again', () => {
		const order = new DraftOrder(6400);
		order.splice(100, 1, []);
		expect([order.pieces, order.at(100)]).toEqual([2, 101]);
		order.splice(100, 0, [100]);
		expect(order.pieces).toBe(1);
		order.splice(0, 6400, []);
		expect(order.pieces).toBe(0);
	});
});
