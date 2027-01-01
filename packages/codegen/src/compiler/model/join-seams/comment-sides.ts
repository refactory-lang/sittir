import type { GrammarJson, GrammarRule } from '@semmetree/model/grammar-json';
import type { CommentSides } from '@semmetree/model/join-seams';
import type { CommentTrialRecord, JoinSeamFacts, TightSeamRecord } from './file.ts';

type Side = keyof CommentSides;
type Kinds = ReadonlySet<string>;

interface Following {
	readonly kinds: Kinds;
	readonly refused: Kinds;
}

interface Places {
	readonly refused: Kinds[];
	readonly within: Set<string>;
}

const NONE: Kinds = new Set();

const isRepeat = (rule: GrammarRule): boolean => rule.type === 'REPEAT' || rule.type === 'REPEAT1';

function* symbolsIn(rule: GrammarRule): Iterable<string> {
	if (rule.type === 'SYMBOL') yield rule.name;
	else if ('members' in rule) for (const member of rule.members) yield* symbolsIn(member);
	else if ('content' in rule) yield* symbolsIn(rule.content);
}

class CommentPlaces {
	readonly #rules: Readonly<Record<string, GrammarRule>>;
	readonly #hidden: ReadonlySet<string>;
	readonly #forms: Kinds;
	readonly #extras: Kinds;
	readonly #tight: ReadonlyMap<string, readonly TightSeamRecord[]>;
	readonly #trials: ReadonlyMap<string, readonly CommentTrialRecord[]>;
	readonly #places = new Map<string, Record<Side, Places>>();

	constructor(grammar: GrammarJson, facts: Pick<JoinSeamFacts, 'commentKinds' | 'commentTrials' | 'tight'>) {
		this.#rules = grammar.rules;
		this.#hidden = new Set([...Object.keys(grammar.rules).filter((name) => name.startsWith('_')), ...(grammar.supertypes ?? []), ...(grammar.inline ?? [])]);
		this.#forms = new Set(facts.commentKinds);
		this.#extras = new Set((grammar.extras ?? []).flatMap((rule) => (rule.type === 'SYMBOL' ? [rule.name] : [])));
		this.#tight = Map.groupBy(facts.tight, (record) => record.seam);
		this.#trials = Map.groupBy(facts.commentTrials, (record) => record.seam);
	}

	solve(): ReadonlyMap<string, CommentSides> {
		const [start] = Object.keys(this.#rules);
		for (const side of ['leading', 'trailing'] as const) this.#placesOf(start!)[side].refused.push(NONE);
		const reached = new Set([start!]);
		for (const name of reached) {
			const rule = this.#rules[name];
			if (rule === undefined) continue;
			for (const used of symbolsIn(rule)) reached.add(used);
			this.#visit(rule, name, 'root');
			if (this.#hidden.has(name)) continue;
			for (const side of ['leading', 'trailing'] as const) for (const kind of this.#edge(rule, side)) this.#placesOf(kind)[side].within.add(name);
		}
		const solved = new Map([...this.#places.keys()].map((name) => [name, { leading: this.#forms, trailing: this.#forms }]));
		for (let changed = true; changed; ) {
			changed = false;
			for (const [name, sides] of this.#places)
				for (const side of ['leading', 'trailing'] as const) {
					const { refused, within } = sides[side];
					const all = [...refused, ...[...within].flatMap((parent) => solved.get(parent)?.[side] ?? [])];
					const left = all.length === 0 ? NONE : all.reduce((held, place) => held.intersection(place));
					if (left.size === solved.get(name)![side].size) continue;
					solved.set(name, { ...solved.get(name)!, [side]: left });
					changed = true;
				}
		}
		const widened = (refused: Kinds): Kinds => (refused.size > 0 && refused.size === this.#forms.size ? refused.union(this.#extras) : refused);
		return new Map([...solved].map(([name, { leading, trailing }]) => [name, { leading: widened(leading), trailing: widened(trailing) }]));
	}

	#placesOf(name: string): Record<Side, Places> {
		let places = this.#places.get(name);
		if (places === undefined) this.#places.set(name, (places = { leading: { refused: [], within: new Set() }, trailing: { refused: [], within: new Set() } }));
		return places;
	}

	#visit(rule: GrammarRule, owner: string, path: string): void {
		const sub = (segment: string): string => (path === 'root' ? segment : `${path}/${segment}`);
		if (rule.type === 'SEQ') {
			for (let next = 1; next < rule.members.length; next++) {
				const following = (after: number) => this.#following(rule.members[next]!, owner, sub(`members.${next}`), `${owner}:${sub(`members.${after}`)}`);
				for (let at = next - 1; at >= 0; at--) {
					this.#gap(rule.members[at]!, following(at));
					if (!this.#nullable(rule.members[at]!)) break;
				}
			}
		}
		if (rule.type === 'REPEAT' || rule.type === 'REPEAT1') this.#gap(rule.content, this.#following(rule.content, owner, sub('content')));
		if (rule.type === 'SEQ' || rule.type === 'CHOICE') rule.members.forEach((member, k) => this.#visit(member, owner, sub(`members.${k}`)));
		else if ('content' in rule && rule.type !== 'TOKEN' && rule.type !== 'IMMEDIATE_TOKEN') this.#visit(rule.content, owner, isRepeat(rule) ? sub('content') : path);
	}

	#gap(previous: GrammarRule, following: readonly Following[]): void {
		if (following.length === 0) return;
		const before = following.map(({ refused }) => refused).reduce((held, refused) => held.intersection(refused));
		for (const kind of this.#edge(previous, 'trailing')) this.#placesOf(kind).trailing.refused.push(before);
		for (const { kinds, refused } of following) for (const kind of kinds) this.#placesOf(kind).leading.refused.push(refused);
	}

	#refusedAt(key: string, after: string | undefined): Kinds | undefined {
		const records = this.#trials.get(key) ?? [];
		const own = records.filter((record) => record.after === after);
		const tight = this.#tight.get(key)?.some((record) => record.after === undefined || record.after === after) === true;
		if (!tight && (after === undefined || own.length === 0)) return undefined;
		const reads = new Set((own.length > 0 ? own : records).flatMap((record) => record.reads));
		return this.#forms.difference(reads);
	}

	#following(rule: GrammarRule, owner: string, path: string, after?: string, seen: readonly string[] = []): readonly Following[] {
		const sub = (segment: string): string => (path === 'root' ? segment : `${path}/${segment}`);
		const tried = this.#refusedAt(`${owner}:${path}`, after);
		const here = tried ?? NONE;
		const joined = (immediate: boolean): Kinds => tried ?? (immediate ? this.#forms : NONE);
		const widened = (found: readonly Following[]): readonly Following[] => (here.size === 0 ? found : found.map(({ kinds, refused }) => ({ kinds, refused: refused.union(here) })));
		switch (rule.type) {
			case 'BLANK':
			case 'EOF':
				return [];
			case 'IMMEDIATE_TOKEN':
				return [{ kinds: NONE, refused: joined(true) }];
			case 'STRING':
			case 'PATTERN':
			case 'TOKEN':
				return [{ kinds: NONE, refused: here }];
			case 'CHOICE':
				return widened(rule.members.flatMap((member, k) => this.#following(member, owner, sub(`members.${k}`), after, seen)));
			case 'SEQ': {
				const found: Following[] = [];
				for (const [k, member] of rule.members.entries()) {
					found.push(...this.#following(member, owner, sub(`members.${k}`), after, seen));
					if (!this.#nullable(member)) break;
				}
				return widened(found);
			}
			case 'SYMBOL': {
				const body = this.#rules[rule.name];
				if (seen.includes(rule.name)) return [];
				if (body !== undefined && this.#hidden.has(rule.name)) return widened(this.#following(body, rule.name, 'root', undefined, [...seen, rule.name]));
				return [{ kinds: new Set([rule.name]), refused: joined(body !== undefined && this.#startsImmediate(body)) }];
			}
			case 'ALIAS': {
				const kinds = new Set([...(rule.named ? [rule.value] : []), ...(rule.content.type === 'SYMBOL' ? [rule.content.name] : [])]);
				return [{ kinds, refused: joined(this.#startsImmediate(rule.content)) }];
			}
			default:
				return widened(this.#following(rule.content, owner, isRepeat(rule) ? sub('content') : path, after, seen));
		}
	}

	#startsImmediate(rule: GrammarRule, seen: readonly string[] = []): boolean {
		switch (rule.type) {
			case 'IMMEDIATE_TOKEN':
				return true;
			case 'BLANK':
			case 'EOF':
			case 'STRING':
			case 'PATTERN':
			case 'TOKEN':
				return false;
			case 'CHOICE':
				return rule.members.every((member) => this.#startsImmediate(member, seen));
			case 'SEQ':
				return rule.members.length > 0 && !this.#nullable(rule.members[0]!) && this.#startsImmediate(rule.members[0]!, seen);
			case 'SYMBOL':
				return !seen.includes(rule.name) && this.#rules[rule.name] !== undefined && this.#startsImmediate(this.#rules[rule.name]!, [...seen, rule.name]);
			default:
				return this.#startsImmediate(rule.content, seen);
		}
	}

	#edge(rule: GrammarRule, side: Side, seen: readonly string[] = []): ReadonlySet<string> {
		switch (rule.type) {
			case 'BLANK':
			case 'EOF':
			case 'IMMEDIATE_TOKEN':
			case 'STRING':
			case 'PATTERN':
			case 'TOKEN':
				return NONE;
			case 'CHOICE':
				return new Set(rule.members.flatMap((member) => [...this.#edge(member, side, seen)]));
			case 'SEQ': {
				const found = new Set<string>();
				for (const member of side === 'leading' ? rule.members : rule.members.toReversed()) {
					for (const kind of this.#edge(member, side, seen)) found.add(kind);
					if (!this.#nullable(member)) break;
				}
				return found;
			}
			case 'SYMBOL': {
				const body = this.#rules[rule.name];
				if (seen.includes(rule.name)) return NONE;
				return body !== undefined && this.#hidden.has(rule.name) ? this.#edge(body, side, [...seen, rule.name]) : new Set([rule.name]);
			}
			case 'ALIAS':
				return new Set([...(rule.named ? [rule.value] : []), ...(rule.content.type === 'SYMBOL' ? [rule.content.name] : [])]);
			default:
				return this.#edge(rule.content, side, seen);
		}
	}

	#nullable(rule: GrammarRule, seen: readonly string[] = []): boolean {
		switch (rule.type) {
			case 'BLANK':
			case 'EOF':
			case 'REPEAT':
				return true;
			case 'STRING':
			case 'PATTERN':
			case 'TOKEN':
			case 'IMMEDIATE_TOKEN':
			case 'ALIAS':
				return false;
			case 'CHOICE':
				return rule.members.some((member) => this.#nullable(member, seen));
			case 'SEQ':
				return rule.members.every((member) => this.#nullable(member, seen));
			case 'SYMBOL':
				return !seen.includes(rule.name) && this.#hidden.has(rule.name) && this.#rules[rule.name] !== undefined && this.#nullable(this.#rules[rule.name]!, [...seen, rule.name]);
			default:
				return this.#nullable(rule.content, seen);
		}
	}
}

export function commentSidesOf(grammar: GrammarJson, facts: Pick<JoinSeamFacts, 'commentKinds' | 'commentTrials' | 'tight'>): ReadonlyMap<string, CommentSides> {
	return new CommentPlaces(grammar, facts).solve();
}
