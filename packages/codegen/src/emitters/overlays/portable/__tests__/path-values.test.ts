import { describe, expect, it } from 'vitest';
import { holds, planSubjects, type PlanItems } from '@semmetree/model/plan-holds';
import { slotClaimsOf, type SlotCondition } from '@semmetree/model/portable-unread';
import type { PortableStep, QueryPlan, QuerySubject, SlotSubject, StepAnchor } from '@semmetree/types/query-plan';
import { entriesHolding } from '../../../../bindings/read-entries.ts';
import { pathValuePlan, withPathValues, type HoldsOne } from '../path-values.ts';

const [KIND, INNER, OTHER] = [7, 8, 9];
const slot = (number: number, kind = KIND): SlotSubject => ({ slots: { [kind]: number } });
const condition = (plan: QueryPlan<QuerySubject>, ...via: readonly PortableStep[]): SlotCondition => ({ via, plan });
const present = (number: number) => condition({ op: 'present', ...slot(number) });
const spells = (text: string, number = 0) => condition({ op: 'eq', text, ...slot(number) });
const claim = (path: string, test: readonly SlotCondition[], ...refines: readonly string[]) => ({ path, test, refines });
const keeps = (...paths: readonly string[]) => (path: string) => paths.includes(path);
const not = (of: QueryPlan<QuerySubject>): QueryPlan<QuerySubject> => ({ op: 'not', of });
const and = (...of: readonly QueryPlan<QuerySubject>[]): QueryPlan<QuerySubject> => ({ op: 'and', of });
const or = (...of: readonly QueryPlan<QuerySubject>[]): QueryPlan<QuerySubject> => ({ op: 'or', of });
const always = (): boolean => true;
const planOf = (claims: Parameters<typeof pathValuePlan>[0], keeping: (path: string) => boolean, holdsOne: HoldsOne = () => false) =>
	pathValuePlan(claims, keeping, {
		holdsOne,
		refuse: (why) => {
			throw new Error(why);
		}
	});

const METHOD = slotClaimsOf([
	claim('m.static.private', [present(1), spells('private')], 'm.private', 'm.static', 'm'),
	claim('m.static.public', [present(1), spells('public')], 'm.public', 'm.static', 'm'),
	claim('m.private', [spells('private')], 'm'),
	claim('m.public', [spells('public')], 'm'),
	claim('m.static', [present(1)], 'm'),
	claim('m', [])
]);

describe('the plan that tests whether the path a node reads as keeps a value', () => {
	it("is the test of the value's own claim, whatever else the path keeps", () => {
		expect(planOf(METHOD, (path) => path.includes('static'), always)).toEqual(present(1).plan);
		expect(planOf(METHOD, (path) => path.includes('private'), always)).toEqual(spells('private').plan);
	});

	it('always holds where every claim keeps the value', () => {
		expect(planOf(METHOD, () => true)).toEqual(and());
	});

	it('leaves out what a narrower claim reads as another value, testing only what the value itself leaves open', () => {
		const claims = slotClaimsOf([claim('f.private', [present(0), present(2)], 'f.public', 'f'), claim('f.public', [present(0)], 'f'), claim('f', [])]);
		expect(planOf(claims, keeps('f.public'))).toEqual(and(present(0).plan, not(present(2).plan)));
	});

	it('leaves out a node that an earlier claim reads otherwise, where neither refines the other', () => {
		const claims = slotClaimsOf([claim('a', [present(0)]), claim('b', [present(1)])]);
		expect(planOf(claims, keeps('b'))).toEqual(and(present(1).plan, not(present(0).plan)));
		expect(planOf(claims, keeps('a'))).toEqual(present(0).plan);
	});

	it('leaves out no claim that cannot hold beside the value: one value has one text and one kind, and a list may hold both', () => {
		const claims = slotClaimsOf([claim('a', [spells('x')]), claim('b', [spells('y')])]);
		expect(planOf(claims, keeps('b'), always)).toEqual(spells('y').plan);
		expect(planOf(claims, keeps('b'), () => false)).toEqual(and(spells('y').plan, not(spells('x').plan)));
	});

	it("leaves out a slot's kind where another condition looks into a value of that kind", () => {
		const claims = slotClaimsOf([claim('a', [condition({ op: 'is', types: [INNER], ...slot(3) }), condition({ op: 'eq', text: 'x', ...slot(0, INNER) }, slot(3))]), claim('b', [])]);
		expect(planOf(claims, keeps('a'))).toEqual({ op: 'child', ...slot(3), of: { op: 'eq', text: 'x', ...slot(0, INNER) } });
	});

	it('writes what several claims share once', () => {
		const claims = slotClaimsOf(['+', '-', '*'].map((text) => claim(`o.${text}.public`, [spells(text), present(1)])));
		expect(planOf(claims, () => true)).toEqual(and(or(spells('+').plan, spells('-').plan, spells('*').plan), present(1).plan));
	});

	it("compares a reached value's own text on the slot that holds it", () => {
		const first = condition({ op: 'eq', text: 'self', self: true }, slot(3), { ...slot(0, INNER), anchor: 'first' });
		expect(planOf(slotClaimsOf([claim('m.hidden', [first], 'm'), claim('m', [])]), keeps('m.hidden'))).toEqual({ op: 'child', ...slot(3), of: { op: 'eq', text: 'self', ...slot(0, INNER), at: 0 } });
	});

	it('steps to a place of a list, as the read counts its items: a text takes a place as a node does', () => {
		const holdsX = { op: 'eq', text: 'x', ...slot(0, INNER) } as const;
		const planBehind = (anchor: StepAnchor) => planOf(slotClaimsOf([claim('m.hidden', [condition(holdsX, { ...slot(2), anchor })], 'm'), claim('m', [])]), keeps('m.hidden'));
		expect(planBehind('first')).toEqual({ op: 'child', ...slot(2), at: 0, of: holdsX });
		expect(planBehind('last')).toEqual({ op: 'child', ...slot(2), at: -1, of: holdsX });
		expect(planBehind('only')).toEqual(and({ op: 'count', min: 1, below: 2, ...slot(2) }, { op: 'child', ...slot(2), at: 0, of: holdsX }));
		expect(() => planBehind('rest')).toThrow('every item of a slot but the first');
	});

	it('tests each claim once at most, however often the claims alternate', () => {
		const claims = slotClaimsOf(Array.from({ length: 40 }, (_, at) => claim(at % 2 === 0 ? 'm' : 'm.static', [present(at)])));
		const plan = planOf(claims, keeps('m.static'));
		expect(JSON.stringify(plan).match(/"present"/g)).toHaveLength(40);
		const nodeHolding = (...filled: readonly number[]): Held => ({ type: KIND, slots: Array.from({ length: 40 }, (_, at) => (filled.includes(at) ? ['z'] : [])) });
		expect([[39], [38, 39], [5, 6], [6, 7], []].map((filled) => holds(plan, planSubjects([nodeHolding(...filled)], items)))).toEqual([true, false, true, false, false]);
	});

	it('is refused where a claim wins over another only when a third holds too', () => {
		expect(() => planOf(slotClaimsOf([claim('a', [present(0)]), claim('b', [present(1)]), claim('a.c', [present(2)], 'a')]), keeps('b'))).toThrow('neither refines the other');
	});
});

interface Held {
	readonly type: number;
	readonly slots: readonly (readonly (Held | string | null)[])[];
}

const items: PlanItems<Held> = {
	isNode: (item): item is Held => typeof item === 'object' && item !== null,
	isChild: (item) => typeof item === 'object' && item !== null,
	itemsIn: (node, { slots }) => (slots[node.type] === undefined ? undefined : node.slots[slots[node.type]!]),
	textOf: (item) => (typeof item === 'string' ? item : undefined),
	typeOf: (item) => (typeof item === 'object' && item !== null ? [(item as Held).type] : []),
	delimiterOf: () => []
};

const CONDITIONS: readonly SlotCondition[] = [
	present(0),
	condition({ op: 'absent', ...slot(0) }),
	spells('a', 1),
	spells('b', 1),
	condition({ op: 'not', of: spells('a', 1).plan }),
	condition({ op: 'is', types: [INNER], ...slot(2) }),
	condition({ op: 'is', types: [OTHER], ...slot(2) }),
	condition({ op: 'eq', text: 'x', ...slot(0, INNER) }, slot(2)),
	condition({ op: 'not', of: { op: 'eq', text: 'x', ...slot(0, INNER) } }, slot(2)),
	condition({ op: 'eq', text: 'x', ...slot(0, INNER) }, { ...slot(2), anchor: 'first' }),
	condition({ op: 'not', of: { op: 'eq', text: 'x', ...slot(0, INNER) } }, { ...slot(2), anchor: 'last' }),
	condition({ op: 'is', types: [INNER], self: true }, { ...slot(2), anchor: 'only' }),
	condition({ op: 'eq', text: 'z', self: true }, { ...slot(2), anchor: 'last' })
];
const FACTS = ['', '.s', '.p', '.q', '.s.p', '.s.q', '.p.q'];
const refinedByPath = (path: string, by: string): boolean => path !== by && path.split('.').every((fact) => by.split('.').includes(fact));

const inner = (type: number, text: string): Held => ({ type, slots: [[text]] });
const nodesWith = (texts: readonly (readonly string[])[], values: readonly (readonly (Held | string | null)[])[]): readonly Held[] =>
	[[], ['z']].flatMap((zero) => texts.flatMap((one) => values.map((two): Held => ({ type: KIND, slots: [zero, one, two] }))));
const ONE_VALUE = nodesWith([[], ['a'], ['b'], ['c']], [[], [inner(INNER, 'x')], [inner(INNER, 'y')], [inner(OTHER, 'x')], ['z']]);
const LISTS = nodesWith([[], ['a'], ['b'], ['a', 'b'], ['b', 'c']], [[], [inner(INNER, 'x')], [inner(INNER, 'y'), inner(OTHER, 'x')], [inner(INNER, 'x'), inner(INNER, 'y')], ['z', inner(INNER, 'x')], [inner(INNER, 'x'), 'z'], [null, inner(INNER, 'x')]]);

describe.each([['slots of one value', always, ONE_VALUE], ['slots that hold lists', (): boolean => false, LISTS]] as const)("the plan and the read, over %s", (_, holdsOne, nodes) => {
	it('agree on every node, for claims taken at random and every choice of the paths that keep the value', () => {
		let seed = 1;
		const below = (limit: number): number => (seed = (seed * 48_271) % 2_147_483_647) % limit;
		const [decided, refused] = [new Set<number>(), new Set<number>()];
		for (let round = 0; round < 400; round++) {
			const paths = Array.from({ length: 2 + below(4) }, () => `m${FACTS[below(FACTS.length)]}`);
			const entries = paths.map((path) => ({
				path,
				refines: [...new Set(paths.filter((other) => refinedByPath(other, path)))],
				test: [...new Set(Array.from({ length: below(4) }, () => CONDITIONS[below(CONDITIONS.length)]!))].map((one) => ({ up: 0, ...one }))
			}));
			const reads = nodes.map((node) => entriesHolding(entries, node, items)[0]?.path);
			const distinct = [...new Set(paths)];
			for (let kept = 0; kept < 2 ** distinct.length; kept++) {
				const keeping = new Set(distinct.filter((_path, at) => (kept & (2 ** at)) !== 0));
				let plan;
				try {
					plan = planOf(slotClaimsOf(entries), (path) => keeping.has(path), holdsOne);
				} catch (error) {
					expect((error as Error).message).toContain('neither refines the other');
					refused.add(round);
					continue;
				}
				decided.add(round);
				for (const [at, node] of nodes.entries())
					if (holds(plan, planSubjects([node], items)) !== (reads[at] !== undefined && keeping.has(reads[at])))
						expect.fail(`${JSON.stringify(entries)} keeping ${[...keeping].join(' ')} on ${JSON.stringify(node)}, read as ${reads[at]}: ${JSON.stringify(plan)}`);
			}
		}
		expect(decided.size).toBeGreaterThan(300);
		expect(refused.size).toBeLessThan(200);
	});
});

describe('a value a path keeps beside the modifiers a structure lists', () => {
	it('is asked by either, and depends on its context where the listed one does', () => {
		const [listed, kept] = [present(0).plan, present(1).plan] as [QueryPlan, QueryPlan];
		expect(withPathValues({ async: listed, static: listed, override: null }, { static: kept, private: kept, override: kept })).toEqual({ async: listed, static: { op: 'or', of: [listed, kept] }, private: kept, override: null });
	});

	it('is the listed modifier alone where the path of this kind never keeps it', () => {
		const listed = present(0).plan as QueryPlan;
		expect(withPathValues({ optional: listed }, { optional: { op: 'or', of: [] } })).toEqual({ optional: listed });
	});
});
