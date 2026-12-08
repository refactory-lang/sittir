import { patternNfa, type CharSet, type PatternNfa } from './pattern-automaton.ts';

interface Step {
	readonly id: number;
	readonly set: CharSet;
	readonly to: number;
}

const MAX_STEPS = 50_000;

function usefulStates(nfa: PatternNfa): ReadonlySet<number> {
	const forward = new Set<number>([nfa.start]);
	const stack = [nfa.start];
	const back: number[][] = nfa.states.map(() => []);
	nfa.states.forEach((state, from) => {
		for (const to of state.epsilon) back[to]!.push(from);
		for (const edge of state.edges) back[edge.to]!.push(from);
	});
	while (stack.length > 0) {
		const at = stack.pop()!;
		const state = nfa.states[at]!;
		for (const next of [...state.epsilon, ...state.edges.map((edge) => edge.to)]) {
			if (!forward.has(next)) {
				forward.add(next);
				stack.push(next);
			}
		}
	}
	const useful = new Set<number>();
	const pending = [nfa.end];
	while (pending.length > 0) {
		const at = pending.pop()!;
		if (useful.has(at) || !forward.has(at)) continue;
		useful.add(at);
		pending.push(...back[at]!);
	}
	return useful;
}

function hasEpsilonCycle(nfa: PatternNfa, useful: ReadonlySet<number>): boolean {
	const colour = new Map<number, 1 | 2>();
	const visit = (at: number): boolean => {
		colour.set(at, 1);
		for (const next of nfa.states[at]!.epsilon) {
			if (!useful.has(next)) continue;
			const seen = colour.get(next);
			if (seen === 1 || (seen === undefined && visit(next))) return true;
		}
		colour.set(at, 2);
		return false;
	};
	return [...useful].some((at) => colour.get(at) === undefined && visit(at));
}

function stepsFrom(nfa: PatternNfa, useful: ReadonlySet<number>): Step[][] | undefined {
	const memo = new Map<number, readonly Omit<Step, 'id'>[]>();
	const reach = (at: number): readonly Omit<Step, 'id'>[] => {
		const known = memo.get(at);
		if (known !== undefined) return known;
		const state = nfa.states[at]!;
		const own = state.edges.filter((edge) => useful.has(edge.to)).map((edge) => ({ set: edge.set, to: edge.to }));
		const out = [...own, ...state.epsilon.filter((next) => useful.has(next)).flatMap(reach)];
		memo.set(at, out);
		return out;
	};
	let id = 0;
	const out: Step[][] = [];
	for (let at = 0; at < nfa.states.length; at++) {
		const steps = useful.has(at) ? reach(at).map((step) => ({ ...step, id: id++ })) : [];
		if (id > MAX_STEPS) return undefined;
		out.push(steps);
	}
	return out;
}

interface Walk {
	readonly node: number;
	readonly next: { readonly to: number; readonly distinct: boolean }[];
}

function productFrom(steps: readonly Step[][], start: number): Walk[] | undefined {
	const width = steps.length;
	const index = new Map<number, number>();
	const walks: Walk[] = [];
	const enter = (p: number, q: number): number => {
		const key = p * width + q;
		let at = index.get(key);
		if (at === undefined) {
			at = walks.length;
			index.set(key, at);
			walks.push({ node: key, next: [] });
		}
		return at;
	};
	enter(start, start);
	for (let i = 0; i < walks.length; i++) {
		if (walks.length > MAX_STEPS) return undefined;
		const p = Math.floor(walks[i]!.node / width);
		const q = walks[i]!.node % width;
		for (const left of steps[p]!) {
			for (const right of steps[q]!) {
				if (!left.set.meets(right.set)) continue;
				walks[i]!.next.push({ to: enter(left.to, right.to), distinct: left.id !== right.id });
			}
		}
	}
	return walks;
}

function componentsOf(walks: readonly Walk[]): number[] {
	const order: number[] = [];
	const seen = walks.map(() => false);
	const reverse: number[][] = walks.map(() => []);
	walks.forEach((walk, from) => walk.next.forEach(({ to }) => reverse[to]!.push(from)));
	for (let root = 0; root < walks.length; root++) {
		if (seen[root]) continue;
		const stack: [number, number][] = [[root, 0]];
		seen[root] = true;
		while (stack.length > 0) {
			const top = stack[stack.length - 1]!;
			const edges = walks[top[0]]!.next;
			if (top[1] < edges.length) {
				const to = edges[top[1]++]!.to;
				if (!seen[to]) {
					seen[to] = true;
					stack.push([to, 0]);
				}
			} else {
				order.push(top[0]);
				stack.pop();
			}
		}
	}
	const component = walks.map(() => -1);
	let count = 0;
	for (const root of order.reverse()) {
		if (component[root] !== -1) continue;
		const stack = [root];
		component[root] = count;
		while (stack.length > 0) {
			for (const from of reverse[stack.pop()!]!) {
				if (component[from] === -1) {
					component[from] = count;
					stack.push(from);
				}
			}
		}
		count++;
	}
	return component;
}

export function backtracksExponentially(pattern: string): boolean | undefined {
	const nfa = patternNfa(pattern);
	if (nfa === undefined) return undefined;
	const useful = usefulStates(nfa);
	if (!useful.has(nfa.start)) return false;
	if (hasEpsilonCycle(nfa, useful)) return true;
	const steps = stepsFrom(nfa, useful);
	if (steps === undefined) return true;
	const walks = productFrom(steps, nfa.start);
	if (walks === undefined) return true;
	const width = steps.length;
	const component = componentsOf(walks);
	const diagonal = new Set<number>();
	walks.forEach((walk, at) => {
		if (Math.floor(walk.node / width) === walk.node % width) diagonal.add(component[at]!);
	});
	return walks.some((walk, at) => walk.next.some(({ to, distinct }) => distinct && component[to] === component[at] && diagonal.has(component[at]!)));
}
