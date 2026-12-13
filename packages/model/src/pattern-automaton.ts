export type CodeRange = readonly [number, number];

export const MAX_CODE_POINT = 0x10ffff;

export class CharSet {
	readonly ranges: readonly CodeRange[];

	private constructor(ranges: readonly CodeRange[]) {
		this.ranges = ranges;
	}

	static readonly EMPTY = new CharSet([]);
	static readonly ALL = new CharSet([[0, MAX_CODE_POINT]]);

	static of(ranges: readonly CodeRange[]): CharSet {
		const sorted = [...ranges].filter(([lo, hi]) => lo <= hi).sort((a, b) => a[0] - b[0]);
		const merged: [number, number][] = [];
		for (const [lo, hi] of sorted) {
			const last = merged.at(-1);
			if (last !== undefined && lo <= last[1] + 1) last[1] = Math.max(last[1], hi);
			else merged.push([lo, hi]);
		}
		return new CharSet(merged);
	}

	static chars(text: string): CharSet {
		return CharSet.of([...text].map((c) => [c.codePointAt(0)!, c.codePointAt(0)!] as const));
	}

	union(other: CharSet): CharSet {
		return CharSet.of([...this.ranges, ...other.ranges]);
	}

	complement(): CharSet {
		const out: CodeRange[] = [];
		let next = 0;
		for (const [lo, hi] of this.ranges) {
			if (lo > next) out.push([next, lo - 1]);
			next = hi + 1;
		}
		if (next <= MAX_CODE_POINT) out.push([next, MAX_CODE_POINT]);
		return new CharSet(out);
	}

	minus(other: CharSet): CharSet {
		return this.complement().union(other).complement();
	}

	has(codePoint: number): boolean {
		return this.ranges.some(([lo, hi]) => lo <= codePoint && codePoint <= hi);
	}

	covers(other: CharSet): boolean {
		return other.minus(this).isEmpty();
	}

	meets(other: CharSet): boolean {
		return !this.minus(other.complement()).isEmpty();
	}

	isEmpty(): boolean {
		return this.ranges.length === 0;
	}

	size(): number {
		return this.ranges.reduce((total, [lo, hi]) => total + hi - lo + 1, 0);
	}
}

export interface DfaEdge {
	readonly set: CharSet;
	readonly to: number;
}

export interface DfaState {
	readonly accepting: boolean;
	readonly edges: readonly DfaEdge[];
}

export interface PatternDfa {
	readonly states: readonly DfaState[];
}

export function shortestAccepted(dfa: PatternDfa): string | undefined {
	return shortestPathFrom(dfa, 0, lowestCode);
}

export const lowestCode = (set: CharSet): number => set.ranges[0]![0];

export function shortestPathFrom(dfa: PatternDfa, start: number, pick: (set: CharSet) => number): string | undefined {
	const paths = new Map<number, string>([[start, '']]);
	const queue = [start];
	for (let head = 0; head < queue.length; head++) {
		const at = queue[head]!;
		if (dfa.states[at]!.accepting) return paths.get(at);
		for (const edge of dfa.states[at]!.edges) {
			if (paths.has(edge.to) || edge.set.isEmpty()) continue;
			paths.set(edge.to, paths.get(at)! + String.fromCodePoint(pick(edge.set)));
			queue.push(edge.to);
		}
	}
	return undefined;
}
