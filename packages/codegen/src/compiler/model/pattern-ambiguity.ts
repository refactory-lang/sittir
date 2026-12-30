import { closingParen, pieceAt } from '../../util/pattern-pieces.ts';
import { parsePattern, UnsupportedPattern, type PatternNode } from './pattern-automaton.ts';
import type { CharSet } from '@sittir/model/pattern-automaton';

interface Move {
	readonly to: number;
	readonly back: boolean;
}

interface Machine {
	readonly edges: { readonly set: CharSet; readonly to: number }[][];
	readonly moves: Move[][];
}

interface Step {
	readonly id: number;
	readonly set: CharSet;
	readonly to: number;
}

const MAX_STEPS = 50_000;
const MAX_COUNT = 64;

class BudgetExceeded extends Error {}

function machineOf(root: PatternNode): { readonly machine: Machine; readonly start: number; readonly end: number } {
	const machine: Machine = { edges: [], moves: [] };
	const state = (): number => {
		if (machine.edges.length >= MAX_STEPS) throw new BudgetExceeded();
		machine.edges.push([]);
		machine.moves.push([]);
		return machine.edges.length - 1;
	};
	const move = (from: number, to: number, back = false): void => {
		machine.moves[from]!.push({ to, back });
	};
	const build = (node: PatternNode, from: number): number => {
		switch (node.type) {
			case 'end':
				throw new UnsupportedPattern('anchor');
			case 'set': {
				const to = state();
				machine.edges[from]!.push({ set: node.set, to });
				return to;
			}
			case 'seq': {
				let at = from;
				for (const item of node.items) at = build(item, at);
				if (node.items.length > 0) return at;
				const to = state();
				move(from, to);
				return to;
			}
			case 'alt': {
				const to = state();
				for (const arm of node.arms) {
					const entry = state();
					move(from, entry);
					move(build(arm, entry), to);
				}
				return to;
			}
			case 'repeat': {
				let at = from;
				for (let i = 0; i < node.min; i++) at = build(node.item, at);
				if (node.max === undefined) {
					const head = state();
					move(at, head);
					const entry = state();
					move(head, entry);
					move(build(node.item, entry), head, true);
					const to = state();
					move(head, to);
					return to;
				}
				const to = state();
				for (let i = node.min; i < node.max; i++) {
					move(at, to);
					at = build(node.item, at);
				}
				move(at, to);
				return to;
			}
		}
	};
	const start = state();
	return { machine, start, end: build(root, start) };
}

function usefulStates(machine: Machine, start: number, end: number): ReadonlySet<number> {
	const forward = new Set<number>([start]);
	const stack = [start];
	const back: number[][] = machine.edges.map(() => []);
	machine.edges.forEach((edges, from) => {
		for (const edge of edges) back[edge.to]!.push(from);
		for (const next of machine.moves[from]!) back[next.to]!.push(from);
	});
	while (stack.length > 0) {
		const at = stack.pop()!;
		for (const next of [...machine.moves[at]!.map((m) => m.to), ...machine.edges[at]!.map((edge) => edge.to)]) {
			if (!forward.has(next)) {
				forward.add(next);
				stack.push(next);
			}
		}
	}
	const useful = new Set<number>();
	const pending = [end];
	while (pending.length > 0) {
		const at = pending.pop()!;
		if (useful.has(at) || !forward.has(at)) continue;
		useful.add(at);
		pending.push(...back[at]!);
	}
	return useful;
}

function stepsFrom(machine: Machine, useful: ReadonlySet<number>): Step[][] | undefined {
	let id = 0;
	let work = 0;
	const reach = (at: number, path: ReadonlySet<number>): { readonly set: CharSet; readonly to: number }[] | undefined => {
		if (++work > MAX_STEPS * 4) return undefined;
		const out = machine.edges[at]!.filter((edge) => useful.has(edge.to));
		const onward = new Set([...path, at]);
		for (const next of machine.moves[at]!) {
			if (!useful.has(next.to) || (next.back && onward.has(next.to))) continue;
			const more = reach(next.to, onward);
			if (more === undefined) return undefined;
			out.push(...more);
			if (out.length > MAX_STEPS) return undefined;
		}
		return out;
	};
	const out: Step[][] = [];
	for (let at = 0; at < machine.edges.length; at++) {
		const found = useful.has(at) ? reach(at, new Set()) : [];
		if (found === undefined) return undefined;
		const first = id;
		id += found.length;
		if (id > MAX_STEPS) return undefined;
		out.push(found.map((step, i) => ({ ...step, id: first + i })));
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
	let pairs = 0;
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
		pairs += steps[p]!.length * steps[q]!.length;
		if (pairs > MAX_STEPS * 4) return undefined;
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

function countsTooLarge(source: string): boolean {
	for (let at = 0; at < source.length; ) {
		const piece = pieceAt(source, at);
		at += piece.text.length;
		if (piece.kind === 'escape' && /^\\[upPk]$/.test(piece.text) && source[at] === '{') {
			const close = source.indexOf('}', at);
			at = close < 0 ? source.length : close + 1;
		} else if (piece.kind === 'char' && piece.text === '{') {
			const bounds = /^(\d+)(?:,(\d*))?\}/.exec(source.slice(at));
			if (bounds !== null && (Number(bounds[1]) > MAX_COUNT || Number(bounds[2] ?? 0) > MAX_COUNT)) return true;
		}
	}
	return false;
}

function anchorless(pattern: string): string {
	const open = pattern.startsWith('^') ? pattern.slice(1) : pattern;
	return open.endsWith('$') && !open.endsWith('\\$') ? open.slice(0, -1) : open;
}

function isUnbounded(source: string, at: number): boolean {
	const mark = source[at];
	return mark === '*' || mark === '+' || (mark === '{' && /^\{\d+,\}/.test(source.slice(at)));
}

function loopsWithin(source: string, from: number, to: number): { readonly loops: boolean; readonly nested: boolean } {
	let loops = false;
	let nested = false;
	for (let at = from; at < to; ) {
		const piece = pieceAt(source, at);
		let end = at + piece.text.length;
		let inner = { loops: false, nested: false };
		if (piece.kind === 'open') {
			const close = closingParen(source, end);
			if (close < 0) return { loops, nested };
			inner = loopsWithin(source, end, close);
			end = close + 1;
		}
		const looped = isUnbounded(source, end);
		nested ||= inner.nested || (looped && inner.loops);
		loops ||= looped || inner.loops;
		at = end;
	}
	return { loops, nested };
}

export function usesUnboundedLoop(pattern: string): boolean {
	return loopsWithin(pattern, 0, pattern.length).loops;
}

export function backtracksExponentially(pattern: string): boolean | undefined {
	const source = anchorless(pattern);
	if (countsTooLarge(source)) return undefined;
	const root = parsePattern(source);
	if (root === undefined) return undefined;
	let built: ReturnType<typeof machineOf>;
	try {
		built = machineOf(root);
	} catch (error) {
		if (error instanceof BudgetExceeded || error instanceof UnsupportedPattern) return undefined;
		throw error;
	}
	const { machine, start, end } = built;
	const useful = usefulStates(machine, start, end);
	if (!useful.has(start)) return false;
	const steps = stepsFrom(machine, useful);
	if (steps === undefined) return undefined;
	const walks = productFrom(steps, start);
	if (walks === undefined) return undefined;
	const width = steps.length;
	const component = componentsOf(walks);
	const diagonal = new Set<number>();
	walks.forEach((walk, at) => {
		if (Math.floor(walk.node / width) === walk.node % width) diagonal.add(component[at]!);
	});
	return walks.some((walk, at) => walk.next.some(({ to, distinct }) => distinct && component[to] === component[at] && diagonal.has(component[at]!)));
}
