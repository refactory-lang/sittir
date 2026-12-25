import { describe, expect, it } from 'vitest';
import { SeamClosure } from '../join-seams/closure.ts';
import { ENTRY, refSource, SeamWalk } from '../join-seams/walk.ts';
import { Witnesses } from '../join-seams/witnesses.ts';

const STATES = 16;
const SYMBOLS = 4;

interface Through {
	readonly from: number;
	readonly callee: number;
	readonly context?: ReadonlyMap<number, number>;
}

function closureOf(prev: Readonly<Record<number, readonly (readonly [number, number])[]>>, throughs: readonly Through[], seamCallee: number) {
	const walk = Object.create(SeamWalk.prototype) as SeamWalk;
	Object.assign(walk, { stateCount: STATES, symbolCount: SYMBOLS });
	const pair = (source: number, symbol: number): number => walk.pairKey(source, symbol);
	const scopes = [0, ...Object.keys(prev).map(Number)];
	const summaries = new Map(scopes.map((scope) => [scope, { lex: new Map(), prev: new Map<number, number>(), through: new Map<number, number>() }]));
	for (const [scope, pairs] of Object.entries(prev)) for (const [source, symbol] of pairs) summaries.get(Number(scope))!.prev.set(pair(source, symbol), 0);
	const edges = [{ callee: seamCallee, context: new Map() }, ...throughs.map(({ callee, context }) => ({ callee, context: context ?? new Map() }))];
	throughs.forEach(({ from }, k) => summaries.get(from)!.through.set(k + 1, 0));
	const sighting = { scope: 0, cont: 0, witness: 0 };
	Object.assign(walk, {
		walked: scopes,
		rootScope: 0,
		calls: new Map(),
		summaries,
		throughs: edges,
		view: { tables: { isValid: () => true } },
		seams: new Map([['seam', { node: 'holder', lexed: [], prev: new Map(), entry: new Map(), through: new Map([[0, sighting]]) }]])
	});
	return { closure: new SeamClosure(walk), pair };
}

describe('the end-prev of a cycle of through edges', () => {
	it('holds every pair the cycle reaches, and a pair an edge resolves from its callee entry', () => {
		const pairsAfter = (seamCallee: number): [number, number][] => {
			const { closure } = closureOf(
				{ 1: [[4, 0]], 2: [[5, 0]], 3: [[ENTRY, 2], [7, 1]] },
				[
					{ from: 1, callee: 2 },
					{ from: 2, callee: 1 },
					{ from: 2, callee: 3, context: new Map([[9, 0]]) }
				],
				seamCallee
			);
			const [seam] = closure.concreteSeams();
			return [...seam!.pairs].map((pair): [number, number] => [closure.walk.sourceOfPair(pair), closure.walk.symbolOfPair(pair)]).sort(([a], [b]) => a - b);
		};
		const reached = [[4, 0], [5, 0], [7, 1], [9, 2]];
		expect(pairsAfter(1)).toEqual(reached);
		expect(pairsAfter(2)).toEqual(reached);
		expect(pairsAfter(3)).toEqual([[7, 1]]);
	});

	it('gives two seams that share a scope the same pairs', () => {
		const { closure, pair } = closureOf({ 1: [[4, 0]], 2: [[5, 0]] }, [{ from: 1, callee: 2 }], 1);
		const [first] = closure.concreteSeams();
		const [again] = closure.concreteSeams();
		expect(new Set(first!.pairs)).toEqual(new Set([pair(4, 0), pair(5, 0)]));
		expect(again!.pairs).toEqual(first!.pairs);
	});
});

describe('the lex lead of a scope', () => {
	function lexClosureOf(lexOf: (witnesses: Witnesses) => readonly (readonly (readonly [source: number, witness: number])[])[]) {
		const witnesses = new Witnesses();
		const summaries = new Map(lexOf(witnesses).map((lex, scope) => [scope, { lex: new Map(lex), prev: new Map(), through: new Map() }]));
		const walk = Object.create(SeamWalk.prototype) as SeamWalk;
		Object.assign(walk, { stateCount: STATES, symbolCount: SYMBOLS, witnesses, summaries, walked: [...summaries.keys()], rootScope: 0, calls: new Map(), throughs: [] });
		return { closure: new SeamClosure(walk), witnesses };
	}

	it('is the cheapest way to each state, through the scopes it refers to', () => {
		const { closure } = lexClosureOf((witnesses) => {
			const costing = (cost: number): number => witnesses.withToken(0, 0, cost);
			return [
				[],
				[[4, costing(2)], [5, costing(3)]],
				[[refSource(1), costing(1)], [4, costing(9)], [5, costing(1)]],
				[[refSource(2), costing(1)], [refSource(1), costing(7)]]
			];
		});
		const costs = (scope: number) => [4, 5, 6].map((state) => closure.lexLead(scope, state)?.cost);
		expect(costs(1)).toEqual([2, 3, undefined]);
		expect(costs(2)).toEqual([3, 1, undefined]);
		expect(costs(3)).toEqual([4, 2, undefined]);
		expect(costs(0)).toEqual([undefined, undefined, undefined]);
	});

	it('goes through the scope that was reached first when several cost the same', () => {
		const bases: number[] = [];
		const { closure, witnesses } = lexClosureOf((store) => {
			const own = Array.from({ length: 6 }, (): [number, number][] => [[4, store.withToken(0, 0, 1)]]);
			for (let scope = 0; scope < own.length; scope++) bases.push(store.withToken(0, scope, 1));
			return [...own, bases.slice(1).map((base, k): [number, number] => [refSource(k + 1), base]).reverse()];
		});
		const lead = closure.lexLead(6, 4)!;
		expect(lead.cost).toBe(2);
		expect(witnesses.prevOf(lead.witness())).toBe(bases[1]);
	});
});

describe('the calls of a scope', () => {
	it('keep the cheapest witness of each source and leave the entries they were given alone', () => {
		const witnesses = new Witnesses();
		const [dear, cheap] = [witnesses.withToken(0, 0, 5), witnesses.withToken(0, 0, 1)];
		const walk = Object.create(SeamWalk.prototype) as SeamWalk;
		Object.assign(walk, { witnesses, calls: new Map(), current: 8 });
		const first = new Map([[1, dear], [2, cheap]]);
		const second = new Map([[1, cheap], [2, dear], [3, dear]]);
		walk['recordCall'](7, dear, first, 0);
		walk['recordCall'](7, dear, second, 0);
		walk['recordCall'](7, dear, new Map([[3, cheap]]), 0);
		expect(walk.calls.get(7)!.get(8)!.lex).toEqual(new Map([[1, cheap], [2, cheap], [3, cheap]]));
		expect(first).toEqual(new Map([[1, dear], [2, cheap]]));
		expect(second).toEqual(new Map([[1, cheap], [2, dear], [3, dear]]));
	});
});
