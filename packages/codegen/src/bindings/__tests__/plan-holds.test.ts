import { describe, expect, it } from 'vitest';
import type { QueryPlan, QuerySubject, SlotSubject, StepAnchor } from '@semmetree/types';
import { holds, type PlanSubjects } from '@semmetree/model/plan-holds';

const DEF = 1;
const NAME = { slots: { [DEF]: 0 } };
const ASYNC = { slots: { [DEF]: 1 } };
const node = { name: ['__init__'], self: ['def __init__(self): pass'] };
const texts = (subject: QuerySubject): readonly string[] =>
	'self' in subject ? node.self : subject.slots[DEF] === 0 ? node.name : [];
const subjects: PlanSubjects = { texts };

describe('holds', () => {
	it('compares a slot\'s texts', () => {
		expect(holds({ op: 'eq', text: '__init__', ...NAME }, subjects)).toBe(true);
		expect(holds({ op: 'match', pattern: '^__', ...NAME }, subjects)).toBe(true);
	});

	it('compares the node\'s own text when the plan names itself', () => {
		const plan: QueryPlan<QuerySubject> = { op: 'match', pattern: '^def __', self: true };
		expect(holds(plan, subjects)).toBe(true);
		expect(holds({ op: 'eq', text: 'pass', self: true }, subjects)).toBe(false);
	});

	it('tests the node types in a slot, or the node\'s own type, when the plan is an `is`', () => {
		const types = (subject: QuerySubject): readonly number[] => ('self' in subject ? [7] : subject.slots[DEF] === 0 ? [1, 2] : []);
		expect(holds({ op: 'is', types: [2, 3], ...NAME }, { texts, types })).toBe(true);
		expect(holds({ op: 'is', types: [3], ...NAME }, { texts, types })).toBe(false);
		expect(holds({ op: 'is', types: [7], self: true }, { texts, types })).toBe(true);
		expect(holds({ op: 'not', of: { op: 'is', types: [3], ...NAME } }, { texts, types })).toBe(true);
	});

	it('holds a presence leaf when the slot has a child to read, and its negation when it has none', () => {
		expect(holds({ op: 'present', ...NAME }, subjects)).toBe(true);
		expect(holds({ op: 'present', ...ASYNC }, subjects)).toBe(false);
		expect(holds({ op: 'not', of: { op: 'present', ...ASYNC } }, subjects)).toBe(true);
	});

	it('holds a presence leaf when the slot has an item, one with no text included, for a caller that counts them', () => {
		const counting = (held: number | undefined): PlanSubjects => ({ texts: () => [], count: () => held });
		expect([undefined, 0, 1].map((held) => holds({ op: 'present', ...NAME }, counting(held)))).toEqual([false, false, true]);
	});

	it('holds no condition on a hole among the children of a child step, and anchors past it', () => {
		const child: PlanSubjects = { texts };
		const always: QueryPlan<QuerySubject> = { op: 'and', of: [] };
		const holding = (children: readonly (PlanSubjects | undefined)[], anchor?: 'first' | 'last'): boolean =>
			holds({ op: 'child', ...NAME, ...(anchor === undefined ? {} : { anchor }), of: always }, { texts, children: () => children });
		expect([holding([undefined, child]), holding([undefined, child], 'first'), holding([undefined, child], 'last')]).toEqual([true, true, true]);
		expect(holding([child, undefined], 'last')).toBe(true);
		expect([holding([undefined]), holding([undefined], 'first')]).toEqual([false, false]);
	});

	it('holds an absence leaf when a reached node has the slot and it holds nothing', () => {
		const empty = (subject: SlotSubject): boolean => subject.slots[DEF] === 1;
		expect(holds({ op: 'absent', ...ASYNC }, { texts, empty })).toBe(true);
		expect(holds({ op: 'absent', ...NAME }, { texts, empty })).toBe(false);
		expect(holds({ op: 'not', of: { op: 'absent', ...NAME } }, { texts, empty })).toBe(true);
		expect(() => holds({ op: 'absent', ...ASYNC }, subjects)).toThrow(/absent/);
	});

	it('refuses an `is` plan when the caller reads no node types', () => {
		expect(() => holds({ op: 'is', types: [1], ...NAME }, subjects)).toThrow(/is/);
	});

	it('holds a child step when its condition holds on a node its slot holds, narrowed by the anchor first', () => {
		interface Tree {
			readonly kind: number;
			readonly slot: number;
			readonly text: string;
			readonly children: readonly Tree[];
		}
		const [FUNCTION, PARAMETERS, PARAMETER, TYPE] = [10, 11, 12, 13];
		const leaf = (kind: number, text: string): Tree => ({ kind, slot: 0, text, children: [] });
		const subjectsOf = (tree: Tree): PlanSubjects => {
			const held = (subject: SlotSubject): readonly Tree[] => tree.children.filter((child) => subject.slots[tree.kind] === child.slot);
			return {
				texts: (subject) => ('self' in subject ? [tree.text] : held(subject).map((child) => child.text)),
				children: (subject) => held(subject).map(subjectsOf)
			};
		};
		const PARAM = { slots: { [PARAMETERS]: 0 } };
		const params = (...texts: string[]): PlanSubjects =>
			subjectsOf({ kind: PARAMETERS, slot: 0, text: '', children: texts.map((text) => ({ kind: PARAMETER, slot: 0, text, children: [leaf(TYPE, text)] })) });
		const typed = (text: string, anchor?: StepAnchor): QueryPlan => ({ op: 'child', ...PARAM, ...(anchor === undefined ? {} : { anchor }), of: { op: 'eq', text, slots: { [PARAMETER]: 0 } } });
		expect(holds(typed('i32'), params('u8', 'i32'))).toBe(true);
		expect(holds(typed('u8', 'first'), params('u8', 'i32'))).toBe(true);
		expect(holds(typed('i32', 'first'), params('u8', 'i32'))).toBe(false);
		expect(holds(typed('i32', 'last'), params('u8', 'i32'))).toBe(true);
		expect(holds(typed('u8', 'only'), params('u8'))).toBe(true);
		expect(holds(typed('u8', 'only'), params('u8', 'i32'))).toBe(false);
		const rest: QueryPlan = { op: 'child', ...PARAM, anchor: 'rest', of: { op: 'and', of: [] } };
		expect([params(), params('u8'), params('u8', 'i32'), params('u8', 'i32', 'f32')].map((list) => holds(rest, list))).toEqual([false, false, true, true]);
		expect(holds(typed('u8', 'rest'), params('u8', 'i32'))).toBe(false);
		expect(holds(typed('i32', 'rest'), params('u8', 'i32'))).toBe(true);
		expect(holds(typed('f32', 'rest'), params('u8', 'i32', 'f32'))).toBe(true);
		const fn = subjectsOf({ kind: FUNCTION, slot: 0, text: '', children: [{ kind: PARAMETERS, slot: 1, text: '', children: [{ kind: PARAMETER, slot: 0, text: 'u8', children: [leaf(TYPE, 'u8')] }] }] });
		expect(holds({ op: 'child', slots: { [FUNCTION]: 1 }, of: typed('u8') }, fn)).toBe(true);
		expect(holds({ op: 'child', slots: { [FUNCTION]: 0 }, of: typed('u8') }, fn)).toBe(false);
		expect(holds({ op: 'child', slots: { [PARAMETERS]: 1 }, of: typed('u8') }, fn)).toBe(false);
	});

	it('holds a count leaf when the slot holds at least its minimum, and a delimiter leaf when a reached list is stamped with one of its flags', () => {
		const ITEMS = { slots: { [DEF]: 2 } };
		const list = (count: number, delimiter: number): PlanSubjects => ({ texts, count: (subject) => (subject.slots[DEF] === 2 ? count : 0), delimiters: () => [delimiter] });
		expect(holds({ op: 'count', min: 2, ...ITEMS }, list(2, 0))).toBe(true);
		expect(holds({ op: 'count', min: 2, ...ITEMS }, list(1, 0))).toBe(false);
		expect(holds({ op: 'count', min: 1, ...NAME }, list(3, 0))).toBe(false);
		expect(holds({ op: 'delimiter', delimiter: 2 }, list(1, 2))).toBe(true);
		expect(holds({ op: 'delimiter', delimiter: 2 }, list(1, 3))).toBe(true);
		expect(holds({ op: 'delimiter', delimiter: 2 }, list(1, 1))).toBe(false);
		expect(holds({ op: 'delimiter', delimiter: 2 }, { texts, delimiters: () => [] })).toBe(false);
	});

	it('holds a trailing separator on one item only when that item is of a kind the list writes alone without it', () => {
		const ITEMS = { slots: { [DEF]: 2 } };
		const REST = 61;
		const WORD = 62;
		const trailing: QueryPlan = {
			op: 'and',
			of: [
				{ op: 'delimiter', delimiter: 2 },
				{ op: 'or', of: [{ op: 'count', min: 2, ...ITEMS }, { op: 'is', types: [REST], ...ITEMS }] }
			]
		};
		const read = (items: readonly number[], delimiter: number): boolean =>
			holds(trailing, { texts, count: () => items.length, types: () => items, delimiters: () => [delimiter] });
		expect(read([REST], 2)).toBe(true);
		expect(read([REST], 0)).toBe(false);
		expect(read([WORD], 2)).toBe(false);
		expect(read([WORD, REST], 2)).toBe(true);
		expect(read([WORD, REST], 0)).toBe(false);
	});

	it('holds no count leaf on a slot the node does not have, a count of zero included, whose negation holds', () => {
		const counting = (held: number | undefined): PlanSubjects => ({ texts, count: () => held });
		const least = (min: number): QueryPlan => ({ op: 'count', min, ...NAME });
		expect([0, 1].map((min) => holds(least(min), counting(undefined)))).toEqual([false, false]);
		expect([0, 1].map((min) => holds(least(min), counting(0)))).toEqual([true, false]);
		expect(holds({ op: 'not', of: least(0) }, counting(undefined))).toBe(true);
	});

	it('holds a count leaf with an upper bound below it alone', () => {
		const counting = (held: number | undefined): PlanSubjects => ({ texts, count: () => held });
		const between = (min: number, below: number): QueryPlan => ({ op: 'count', min, below, ...NAME });
		expect([1, 2, 3].map((held) => holds(between(2, 3), counting(held)))).toEqual([false, true, false]);
		expect([0, 1].map((held) => holds(between(0, 1), counting(held)))).toEqual([true, false]);
		expect(holds(between(0, 0), counting(0))).toBe(false);
		expect(holds(between(0, 9), counting(undefined))).toBe(false);
	});

	it('refuses a count or delimiter leaf when the caller reads no counts or stamps', () => {
		expect(() => holds({ op: 'count', min: 1, ...NAME }, subjects)).toThrow(/count/);
		expect(() => holds({ op: 'delimiter', delimiter: 2 }, subjects)).toThrow(/delimiter/);
	});

	it('spells true as an empty and, and false as an empty or', () => {
		expect(holds({ op: 'and', of: [] }, subjects)).toBe(true);
		expect(holds({ op: 'or', of: [] }, subjects)).toBe(false);
	});

	it('refuses a child step when the caller reads no children', () => {
		expect(() => holds({ op: 'child', ...NAME, of: { op: 'and', of: [] } }, subjects)).toThrow(/child/);
	});

	it('combines self and slot conditions', () => {
		expect(holds({ op: 'and', of: [{ op: 'eq', text: '__init__', ...NAME }, { op: 'not', of: { op: 'eq', text: 'x', self: true } }] }, subjects)).toBe(true);
	});
});
