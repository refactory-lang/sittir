import type { RenderRule } from '@semmetree/model/rule';
import { guaranteesOne } from '@semmetree/model/multiplicity';
import type { ReservedWordsets } from '../types.ts';
import { CHOICE, PATTERN, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import {
	storageNodeOf,
	AbstractAssembledCompound,
	AssembledPattern,
	isFixedTextLeaf,
	isLexicalToken,
	wordCharPredicate,
	type AssembledNode,
	type Delimited,
	type DelimiterEnd,
	type FreeText
} from './node-map.ts';
import { admitsInside, dfaAccepts, includesNonEmpty, leadingChars, patternDfa } from './pattern-automaton.ts';
import { CharSet, shortestAccepted } from '@semmetree/model/pattern-automaton';
import { delimiterOwners } from './delimiter-facets.ts';

function firstChars(text: string): CharSet {
	return text === '' ? CharSet.EMPTY : CharSet.chars(text[0]!);
}

function patternLeaders(pattern: string | undefined): CharSet {
	const dfa = pattern === undefined ? undefined : patternDfa(pattern);
	return dfa === undefined ? CharSet.ALL : leadingChars(dfa);
}

function childRules(rule: RenderRule): readonly RenderRule[] {
	if ('members' in rule && Array.isArray(rule.members)) return rule.members as readonly RenderRule[];
	return 'content' in rule && rule.content !== undefined ? [rule.content as RenderRule] : [];
}

interface TextLeaf {
	readonly name: string | undefined;
	readonly pattern: string | undefined;
}

export type RenderTable = Readonly<Record<string, RenderRule>>;

export interface ModelTrees {
	readonly nodes: ReadonlyMap<string, AssembledNode>;
	readonly rules: RenderTable;
}

class DelimitedFacts {
	private readonly nodes: ReadonlyMap<string, AssembledNode>;
	private readonly leaders = new Map<string, CharSet>();
	readonly rules: RenderTable;

	constructor(nodes: ReadonlyMap<string, AssembledNode>, rules: RenderTable) {
		this.nodes = nodes;
		this.rules = rules;
	}

	leadersOfKind(kind: string): CharSet {
		const known = this.leaders.get(kind);
		if (known !== undefined) return known;
		this.leaders.set(kind, CharSet.EMPTY);
		const node = this.nodes.get(kind);
		let result = CharSet.EMPTY;
		const nodeStorage = storageNodeOf(node);
		if (nodeStorage instanceof AssembledPattern) result = patternLeaders(nodeStorage.textPattern);
		else if (nodeStorage !== undefined && isFixedTextLeaf(nodeStorage)) result = firstChars(nodeStorage.text);
		else if (nodeStorage instanceof AbstractAssembledCompound) result = this.leadersOfRule(this.rules[nodeStorage.kind]!);
		this.leaders.set(kind, result);
		return result;
	}

	leadersOfRule(rule: RenderRule): CharSet {
		if (rule.type === STRING) return firstChars(rule.value);
		if (rule.type === PATTERN) return patternLeaders(rule.value);
		if (rule.type === SYMBOL) return this.leadersOfKind(rule.name);
		if (rule.type === SEQ) {
			let result = CharSet.EMPTY;
			for (const member of rule.members) {
				result = result.union(this.leadersOfRule(member));
				if (guaranteesOne(member.multiplicity)) break;
			}
			return result;
		}
		return childRules(rule).reduce((all, child) => all.union(this.leadersOfRule(child)), CharSet.EMPTY);
	}


	alternatives(rule: RenderRule, seen = new Set<string>()): readonly RenderRule[] {
		if (rule.type === CHOICE) return rule.members.flatMap((arm) => this.alternatives(arm, seen));
		if (rule.type === SYMBOL) {
			const node = this.nodes.get(rule.name);
			const nodeStorage = storageNodeOf(node);
			if (nodeStorage instanceof AbstractAssembledCompound && this.rules[nodeStorage.kind]!.type === CHOICE && !seen.has(rule.name)) {
				seen.add(rule.name);
				return this.alternatives(this.rules[nodeStorage.kind]!, seen);
			}
			return [rule];
		}
		if (rule.type === SEQ) return [rule];
		return childRules(rule).length > 0 ? childRules(rule).flatMap((child) => this.alternatives(child, seen)) : [rule];
	}

	variableLeaves(rule: RenderRule, seen = new Set<string>()): number {
		if (rule.type === STRING) return 0;
		if (rule.type === PATTERN) return 1;
		if (rule.type === SYMBOL) {
			const node = this.nodes.get(rule.name);
			const nodeStorage = storageNodeOf(node);
			if (nodeStorage instanceof AssembledPattern) return 1;
			if (!(nodeStorage instanceof AbstractAssembledCompound) || seen.has(rule.name)) return 0;
			seen.add(rule.name);
			return this.variableLeaves(this.rules[nodeStorage.kind]!, seen);
		}
		return rule.type === CHOICE
			? Math.max(0, ...rule.members.map((member) => this.variableLeaves(member, new Set(seen))))
			: childRules(rule).reduce((total, child) => total + this.variableLeaves(child, seen), 0);
	}

	textLeaves(rule: RenderRule, seen = new Set<string>()): readonly TextLeaf[] {
		if (rule.type === STRING) return [];
		if (rule.type === PATTERN) return [{ name: undefined, pattern: rule.value }];
		if (rule.type === SYMBOL) {
			const node = this.nodes.get(rule.name);
			const nodeStorage = storageNodeOf(node);
			if (nodeStorage instanceof AssembledPattern) return [{ name: rule.name, pattern: nodeStorage.textPattern }];
			if (!(nodeStorage instanceof AbstractAssembledCompound) || seen.has(rule.name)) return [];
			seen.add(rule.name);
			return this.textLeaves(this.rules[nodeStorage.kind]!, seen);
		}
		return childRules(rule).flatMap((child) => this.textLeaves(child, new Set(seen)));
	}

	isText(rule: RenderRule, seen = new Set<string>()): boolean {
		if (rule.type === STRING || rule.type === PATTERN) return true;
		if (rule.type === SYMBOL) {
			const node = this.nodes.get(rule.name);
			const nodeStorage = storageNodeOf(node);
			if (nodeStorage instanceof AssembledPattern || (node !== undefined && isFixedTextLeaf(node))) return true;
			if (!(nodeStorage instanceof AbstractAssembledCompound) || seen.has(rule.name)) return false;
			seen.add(rule.name);
			return this.isText(this.rules[nodeStorage.kind]!, seen);
		}
		return childRules(rule).every((child) => this.isText(child, seen));
	}
}

function endOf(member: RenderRule, nodes: ReadonlyMap<string, AssembledNode>): DelimiterEnd | undefined {
	if (member.multiplicity !== undefined) return undefined;
	if (member.type === STRING) return { text: member.value };
	if (member.type !== SYMBOL) return undefined;
	const node = nodes.get(member.name);
	if (node === undefined) return undefined;
	const nodeStorage = storageNodeOf(node);
	if (isFixedTextLeaf(nodeStorage)) return { text: nodeStorage.text };
	return isLexicalToken(node) ? { slot: member.fieldName ?? member.name } : undefined;
}

function leadingEndsOf(members: readonly RenderRule[], nodes: ReadonlyMap<string, AssembledNode>): readonly DelimiterEnd[] {
	const ends = members.map((member) => endOf(member, nodes));
	const at = ends.findIndex((end, i) => end === undefined || (i > 0 && end.text === undefined));
	return (at === -1 ? ends : ends.slice(0, at)) as readonly DelimiterEnd[];
}

const WORD_PROBE_LIMIT = 4096;

function holdsWordChar(set: CharSet, isWordChar: (char: string) => boolean): boolean {
	if (set.size() > WORD_PROBE_LIMIT) return true;
	return set.ranges.some(([lo, hi]) => {
		for (let code = lo; code <= hi; code++) if (isWordChar(String.fromCodePoint(code))) return true;
		return false;
	});
}

export type LeafSafety = 'guard-excludes-closer' | 'reserved-word' | 'regular-token' | 'unguarded';

export interface DelimitedLeafVerdict {
	readonly kind: string;
	readonly leaf: string;
	readonly closer: string | undefined;
	readonly safety: LeafSafety;
}

export interface DelimitedGrammarFacts {
	readonly word: string | null | undefined;
	readonly reserved: ReservedWordsets | undefined;
	readonly externals: ReadonlySet<string>;
}

interface ContentArms {
	readonly leading: readonly DelimiterEnd[];
	readonly open: DelimiterEnd;
	readonly close: DelimiterEnd;
	readonly closing: CharSet;
	readonly arms: readonly RenderRule[];
	readonly freeTextLeaves: readonly number[];
}

function contentArmsOf(node: AbstractAssembledCompound, facts: DelimitedFacts, nodes: ReadonlyMap<string, AssembledNode>): ContentArms | undefined {
	const rule = facts.rules[node.kind]!;
	if (rule.type !== SEQ || rule.members.length < 3) return undefined;
	const leading = leadingEndsOf(rule.members.slice(0, -1), nodes);
	const open = leading.at(-1);
	const close = endOf(rule.members.at(-1)!, nodes);
	if (open === undefined || close === undefined) return undefined;
	const arms = rule.members.slice(leading.length, -1).flatMap((member) => facts.alternatives(member));
	const freeTextLeaves = arms.map((arm) => (facts.isText(arm) ? facts.variableLeaves(arm) : 0));
	if (!freeTextLeaves.some((leaves) => leaves > 0)) return undefined;
	return { leading, open, close, closing: facts.leadersOfRule(rule.members.at(-1)!), arms, freeTextLeaves };
}

function hazardousArms(content: ContentArms, facts: DelimitedFacts): { readonly hazardous: readonly boolean[]; readonly otherLeaders: CharSet } {
	const armLeaders = content.arms.map((arm) => facts.leadersOfRule(arm));
	const hazardous = content.arms.map((_, i) => content.freeTextLeaves[i] === 1 && armLeaders[i]!.meets(content.closing));
	return { hazardous, otherLeaders: armLeaders.reduce((all, leaders, i) => (hazardous[i] ? all : all.union(leaders)), CharSet.EMPTY) };
}

function reopeningEnds(open: string, close: string): readonly string[] {
	const shared = Math.min(open.length - 1, close.length);
	return Array.from({ length: Math.max(0, shared) }, (_, at) => at + 1).flatMap((length) => (open.endsWith(close.slice(0, length)) ? [open.slice(0, -length)] : []));
}

function delimitedVerdictOf(
	node: AbstractAssembledCompound,
	facts: DelimitedFacts,
	nodes: ReadonlyMap<string, AssembledNode>,
	isWordChar: (char: string) => boolean,
	externals: ReadonlySet<string>
): { readonly delimited?: Delimited; readonly skipped?: { readonly closer: string | undefined; readonly content: readonly RenderRule[] } } | undefined {
	const content = contentArmsOf(node, facts, nodes);
	if (content === undefined) return undefined;
	const { open, close, closing, arms, freeTextLeaves } = content;
	const skipped = { closer: close.text, content: arms.filter((_, i) => freeTextLeaves[i]! > 0) };
	if (holdsWordChar(closing, isWordChar)) return { skipped };
	const { hazardous, otherLeaders } = hazardousArms(content, facts);
	if (!hazardous.some(Boolean)) return { skipped };
	const excluded = otherLeaders.union(closing);
	const nodeKinds = arms.flatMap((arm) => (arm.type === SYMBOL && !facts.isText(arm) ? [arm.name] : []));
	const scanned = arms.some((arm, i) => hazardous[i] && facts.textLeaves(arm).some(({ name }) => name !== undefined && externals.has(name)));
	const excludedEnds = scanned && open.text !== undefined && close.text !== undefined ? reopeningEnds(open.text, close.text) : [];
	return { delimited: { open, close, excluded: excluded.ranges, excludedEnds, nodeKinds, varying: open.slot !== undefined || close.slot !== undefined } };
}

function delimiterSlotsOf(node: AbstractAssembledCompound, facts: DelimitedFacts, nodes: ReadonlyMap<string, AssembledNode>): readonly string[] {
	const content = contentArmsOf(node, facts, nodes);
	return content === undefined ? [] : [...content.leading, content.close].flatMap(({ slot }) => (slot === undefined ? [] : [slot]));
}

function acceptsAlone(pattern: string | undefined, chars: CharSet): boolean {
	const dfa = pattern === undefined ? undefined : patternDfa(pattern);
	if (dfa === undefined || chars.size() > WORD_PROBE_LIMIT) return true;
	return chars.ranges.some(([lo, hi]) => {
		for (let code = lo; code <= hi; code++) if (dfaAccepts(dfa, String.fromCodePoint(code))) return true;
		return false;
	});
}

export function freeTextOf(node: AbstractAssembledCompound, { nodes, rules }: ModelTrees, escape: string | undefined): FreeText | undefined {
	const facts = new DelimitedFacts(nodes, rules);
	const content = contentArmsOf(node, facts, nodes);
	if (content === undefined) return undefined;
	const { hazardous, otherLeaders: leaders } = hazardousArms(content, facts);
	const otherLeaders = escape === undefined ? leaders : leaders.minus(CharSet.chars(escape));
	if (otherLeaders.isEmpty()) return undefined;
	const leaves = [
		...new Set(
			content.arms
				.filter((_, i) => hazardous[i])
				.flatMap((arm) => facts.textLeaves(arm))
				.flatMap((leaf) => (leaf.name !== undefined && acceptsAlone(leaf.pattern, otherLeaders) ? [leaf.name] : []))
		)
	];
	if (leaves.length === 0) return undefined;
	const candidates = content.arms.flatMap((arm, i) =>
		hazardous[i] ? facts.textLeaves(arm).flatMap((leaf) => (leaf.name === undefined ? [] : [leaf.name])) : arm.type === SYMBOL ? [arm.name] : []
	);
	const opened = [...new Set(candidates)].filter((kind) => !leaves.includes(kind) && facts.leadersOfKind(kind).meets(otherLeaders));
	return { leaves, excluded: otherLeaders.ranges, opened };
}

export function textCanClose(node: AbstractAssembledCompound, tokens: readonly [open: string, close: string], { nodes, rules }: ModelTrees): boolean {
	const facts = new DelimitedFacts(nodes, rules);
	const rule = rules[node.kind]!;
	const members = rule.type === SEQ ? rule.members : [];
	const [open, close] = tokens.map((kind) => members.findIndex((member) => member.type === SYMBOL && member.name === kind)) as [number, number];
	const closing = facts.leadersOfKind(tokens[1]);
	return members
		.slice(open + 1, close)
		.flatMap((member) => facts.alternatives(member))
		.some((arm) => facts.isText(arm) && facts.variableLeaves(arm) > 0 && facts.leadersOfRule(arm).meets(closing));
}

export function contentLeavesOf(node: AbstractAssembledCompound, { nodes, rules }: ModelTrees, pattern: string): readonly string[] {
	const facts = new DelimitedFacts(nodes, rules);
	const content = contentArmsOf(node, facts, nodes);
	const facet = patternDfa(pattern);
	if (content === undefined || facet === undefined) return [];
	return [
		...new Set(
			content.arms.flatMap((arm) => facts.textLeaves(arm)).flatMap((leaf) => {
				const dfa = leaf.name === undefined || leaf.pattern === undefined ? undefined : patternDfa(leaf.pattern);
				return dfa !== undefined && includesNonEmpty(facet, dfa) ? [leaf.name!] : [];
			})
		)
	];
}

function reservedTexts(reserved: ReservedWordsets | undefined, nodes: ReadonlyMap<string, AssembledNode>): ReadonlySet<string> {
	const texts = new Set<string>();
	for (const entry of reserved?.global ?? []) {
		if (entry.type === STRING) texts.add(entry.value);
		else if (entry.type === SYMBOL) {
			const node = nodes.get(entry.name);
			const nodeStorage = storageNodeOf(node);
			if (nodeStorage !== undefined && isFixedTextLeaf(nodeStorage)) texts.add(nodeStorage.text);
		}
	}
	return texts;
}

function leafSafety(
	leaf: TextLeaf,
	closer: string | undefined,
	grammar: DelimitedGrammarFacts,
	reserved: ReadonlySet<string>,
	isWordChar: (char: string) => boolean
): LeafSafety {
	if (closer !== undefined) {
		const dfa = leaf.pattern === undefined ? undefined : patternDfa(leaf.pattern);
		if (dfa !== undefined && !admitsInside(dfa, closer)) return 'guard-excludes-closer';
		const wordShaped = closer !== '' && [...closer].every(isWordChar);
		if (wordShaped && leaf.name !== undefined && leaf.name === grammar.word && reserved.has(closer)) return 'reserved-word';
	}
	return leaf.name !== undefined && grammar.externals.has(leaf.name) ? 'unguarded' : 'regular-token';
}

export function stampDelimited({ nodes, rules }: ModelTrees, wordMatcher: RegExp | undefined, lineBreaks: CharSet, externals: ReadonlySet<string>): void {
	const facts = new DelimitedFacts(nodes, rules);
	const isWordChar = wordCharPredicate(wordMatcher);
	const derived = delimiterOwners(nodes);
	for (const node of nodes.values()) {
		if (node.modelType === 'alias' || !(node instanceof AbstractAssembledCompound)) continue;
		node.delimiterSlots = delimiterSlotsOf(node, facts, nodes);
		if (derived.has(node.kind)) continue;
		const delimited = delimitedVerdictOf(node, facts, nodes, isWordChar, externals)?.delimited;
		node.delimited = delimited && { ...delimited, excluded: CharSet.of(delimited.excluded).union(lineBreaks).ranges };
		if (delimited !== undefined) node.delimiterSamples = delimiterSamplesOf(facts.rules[node.kind]!, nodes);
	}
}

function delimiterSamplesOf(rule: RenderRule, nodes: ReadonlyMap<string, AssembledNode>): ReadonlyMap<string, string> {
	const samples = new Map<string, string>();
	if (rule.type !== SEQ) return samples;
	for (const member of [rule.members[0]!, rule.members.at(-1)!]) {
		if (member.type !== SYMBOL) continue;
		const leaf = storageNodeOf(nodes.get(member.name));
		const dfa = leaf instanceof AssembledPattern && leaf.textPattern !== undefined ? patternDfa(leaf.textPattern) : undefined;
		const sample = dfa === undefined ? undefined : shortestAccepted(dfa);
		if (sample !== undefined) samples.set(member.name, sample);
	}
	return samples;
}

export function delimitedLeafVerdicts(
	{ nodes, rules }: ModelTrees,
	wordMatcher: RegExp | undefined,
	grammar: DelimitedGrammarFacts
): readonly DelimitedLeafVerdict[] {
	const facts = new DelimitedFacts(nodes, rules);
	const isWordChar = wordCharPredicate(wordMatcher);
	const reserved = reservedTexts(grammar.reserved, nodes);
	const derived = delimiterOwners(nodes);
	const out: DelimitedLeafVerdict[] = [];
	for (const [kind, node] of nodes) {
		const nodeStorage = storageNodeOf(node);
		if (!(nodeStorage instanceof AbstractAssembledCompound) || derived.has(kind)) continue;
		const skipped = delimitedVerdictOf(nodeStorage, facts, nodes, isWordChar, grammar.externals)?.skipped;
		if (skipped === undefined) continue;
		const leaves = new Map(skipped.content.flatMap((arm) => facts.textLeaves(arm)).map((leaf) => [leaf.name ?? `/${leaf.pattern}/`, leaf]));
		for (const [leafName, leaf] of leaves) {
			out.push({ kind, leaf: leafName, closer: skipped.closer, safety: leafSafety(leaf, skipped.closer, grammar, reserved, isWordChar) });
		}
	}
	return out;
}
