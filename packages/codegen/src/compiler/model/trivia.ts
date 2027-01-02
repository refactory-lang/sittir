import type { NodeMap } from '../types.ts';
import { emitShapeFailure } from '../diagnostics/emit-diagnostics.ts';
import {
	storageNodeOf,
	AbstractAssembledCompound,
	AssembledEnum,
	AssembledPattern,
	type AssembledNode,
	AssembledPunctuation,
	AssembledSupertype,
	isLexicalToken,
	type StorageNode,
	storageKindOfRef,
	type AdmitsOnlyTightCtx,
	surfaceNodeOf
} from './node-map.ts';
import { keywordPresenceKind } from './field-storage.ts';
import { breaksStandAlone, carriageReturnsOf, edgeChars, endsWithLineBreak, opensLineEnd, patternDfa, requiresNonSpace } from './pattern-automaton.ts';
import { lineEndingsOf } from './line-endings.ts';
import { declaresWhitespace, depthMembersOf, layoutSymbolsOf } from './layout-kinds.ts';
import { SUPERTYPE, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { resolveFieldStorageInfo } from './field-storage.ts';
import { extrasClosure } from '../../dsl/extras.ts';
import { isDepthText } from '../../dsl/primitives/spacing.ts';
import { DEDENT_TEXT } from '@semmetree/model/spacing';
import { admitsWhitespaceMember } from '../../dsl/whitespace.ts';
import { ruleListParts } from '../../dsl/rule-patterns.ts';
import { RuleWalker } from '../../dsl/rule-walker.ts';
import type { RenderRule } from '@semmetree/model/rule';
import { CharSet, type PatternDfa } from '@semmetree/model/pattern-automaton';

const triviaKindsByNodeMap = new WeakMap<NodeMap, ReadonlySet<string>>();
const lineTerminatedByNodeMap = new WeakMap<NodeMap, Map<string, boolean | undefined>>();

export function namedExtras(nodeMap: NodeMap): boolean {
	return ruleListParts(nodeMap.extras ?? []).names.length > 0;
}

export function triviaKinds(nodeMap: NodeMap): ReadonlySet<string> {
	const cached = triviaKindsByNodeMap.get(nodeMap);
	if (cached !== undefined) return cached;
	const kinds = extrasClosure(
		[...ruleListParts(nodeMap.extras ?? []).names, ...whitespaceTriviaKinds(nodeMap), ...depthTriviaKinds(nodeMap)],
		[...nodeMap.nodes].flatMap(([kind, node]) => (storageNodeOf(node) instanceof AssembledSupertype ? [kind] : [])),
		(kind) => {
			const nodeStorage = storageNodeOf(nodeMap.nodes.get(kind));
			return nodeStorage instanceof AssembledSupertype
				? nodeStorage.subtypeNames.filter((subtype) => nodeMap.nodes.has(subtype))
				: undefined;
		}
	);
	triviaKindsByNodeMap.set(nodeMap, kinds);
	return kinds;
}

export function triviaWithoutFullForm(nodeMap: NodeMap): number[] {
	const trivia = triviaKinds(nodeMap);
	return [...nodeMap.nodes]
		.flatMap(([kind, node]) => {
			const nodeStorage = storageNodeOf(node);
			const leavesTextOut = nodeStorage instanceof AbstractAssembledCompound && nodeStorage.fullForm === undefined;
			return node.kindId !== undefined && leavesTextOut && (node.triviaInterior || trivia.has(kind)) ? [node.kindId] : [];
		})
		.sort((a, b) => a - b);
}

export function depthTriviaKinds(nodeMap: NodeMap): string[] {
	if (whitespaceTriviaKinds(nodeMap).length === 0) return [];
	const { indent, dedent } = depthMembersOf(nodeMap);
	return [indent, dedent].filter((kind): kind is string => kind !== undefined);
}

export function lexicalExtrasRun(nodeMap: NodeMap): RegExp | undefined {
	return nodeMap.nodelessExtrasRun;
}

export function whitespaceTriviaKinds(nodeMap: NodeMap): string[] {
	const nodelessExtrasRun = lexicalExtrasRun(nodeMap);
	if (nodelessExtrasRun === undefined || !declaresWhitespace(nodeMap)) return [];
	return [...layoutSymbolsOf(nodeMap).values()].filter((kind) => {
		const nodeStorage = storageNodeOf(nodeMap.nodes.get(kind));
		return nodeStorage instanceof AssembledPunctuation && !isDepthText(nodeStorage.text) && admitsWhitespaceMember(nodelessExtrasRun, kind, nodeStorage.text);
	});
}

const layoutBreakKindsByNodeMap = new WeakMap<NodeMap, ReadonlySet<string>>();
const carriageReturnKindsByNodeMap = new WeakMap<NodeMap, ReadonlySet<string>>();

export function isLineBreakText(nodeMap: NodeMap, text: string): boolean {
	const breaks = lineEndingsOf(nodeMap).breaks.chars;
	return text !== '' && [...text].every((char) => breaks.has(char.codePointAt(0)!));
}

export function spellsLineBreak(nodeMap: NodeMap, token: { readonly literalText?: string } | undefined): boolean {
	return token?.literalText !== undefined && isLineBreakText(nodeMap, token.literalText);
}

export function layoutBreakKinds(nodeMap: NodeMap): ReadonlySet<string> {
	const cached = layoutBreakKindsByNodeMap.get(nodeMap);
	if (cached !== undefined) return cached;
	const endsInItsBreak = (nodeStorage: StorageNode): boolean =>
		nodeStorage.endTerminals.length > 0 && nodeStorage.endTerminals.every((end) => end !== 'empty' && 'literal' in end && isLineBreakText(nodeMap, end.literal));
	const kinds = new Set(layoutTriviaKinds(nodeMap));
	for (const [kind, node] of nodeMap.nodes) {
		const nodeStorage = storageNodeOf(node);
		if (lineTerminated(nodeMap, kind) === true || (node.triviaInterior && carriageReturnKinds(nodeMap).has(kind)) || (isLexicalToken(nodeStorage) && ((!nodeStorage.immediate && endsInItsBreak(nodeStorage)) || isBreaksOrHoldsNone(nodeMap, nodeStorage)))) kinds.add(kind);
	}
	layoutBreakKindsByNodeMap.set(nodeMap, kinds);
	return kinds;
}

function isBreaksOrHoldsNone(nodeMap: NodeMap, nodeStorage: StorageNode): boolean {
	const breaks = lineEndingsOf(nodeMap).breaks.chars;
	const apart = (chars: CharSet): boolean => breaks.covers(chars) || !breaks.meets(chars);
	if (nodeStorage instanceof AssembledEnum) {
		return nodeStorage.values.some((value) => isLineBreakText(nodeMap, value)) && nodeStorage.values.every((value) => apart(CharSet.chars(value)));
	}
	const text = wholeTextOf(nodeStorage);
	return text !== undefined && breaksStandAlone(text, breaks) && endPatternsOf(nodeStorage).every((end) => apart(edgeChars(end)));
}

export function carriageReturnKinds(nodeMap: NodeMap): ReadonlySet<string> {
	const cached = carriageReturnKindsByNodeMap.get(nodeMap);
	if (cached !== undefined) return cached;
	const swallows = (node: AssembledNode): boolean => {
		const nodeStorage = storageNodeOf(node);
		if (!isLexicalToken(nodeStorage)) return false;
		const text = wholeTextOf(nodeStorage);
		const returns = (text === undefined ? endPatternsOf(nodeStorage) : [text]).map(carriageReturnsOf);
		return returns.some(({ swallowed }) => swallowed) && (node.triviaInterior || !returns.some(({ held }) => held));
	};
	const kinds = new Set([...nodeMap.nodes].flatMap(([kind, node]) => (lineTerminated(nodeMap, kind) === true || swallows(node) ? [kind] : [])));
	carriageReturnKindsByNodeMap.set(nodeMap, kinds);
	return kinds;
}

function wholeTextOf(nodeStorage: StorageNode | undefined): PatternDfa | undefined {
	return nodeStorage instanceof AssembledPattern && nodeStorage.textPattern !== undefined ? patternDfa(nodeStorage.textPattern) : undefined;
}

function endPatternsOf(nodeStorage: StorageNode): PatternDfa[] {
	return nodeStorage.endTerminals.flatMap((end) => {
		const dfa = end !== 'empty' && 'pattern' in end ? patternDfa(end.pattern) : undefined;
		return dfa === undefined ? [] : [dfa];
	});
}

function continuesLine(nodeMap: NodeMap, kind: string): boolean {
	const text = wholeTextOf(storageNodeOf(nodeMap.nodes.get(kind)));
	const { breaks, whitespace } = lineEndingsOf(nodeMap);
	return text !== undefined && requiresNonSpace(text, whitespace) && endsWithLineBreak(text, breaks.chars);
}

export function layoutTriviaKinds(nodeMap: NodeMap): string[] {
	return [...new Set([...whitespaceTriviaKinds(nodeMap), ...depthTriviaKinds(nodeMap), ...continuationTriviaKinds(nodeMap)])];
}

export function continuationTriviaKinds(nodeMap: NodeMap): string[] {
	const kinds = triviaKinds(nodeMap);
	const direct = [...kinds].filter((kind) => continuesLine(nodeMap, kind));
	const byDefault = [...kinds].flatMap((kind) => {
		const nodeStorage = storageNodeOf(nodeMap.nodes.get(kind));
		const arm = nodeStorage instanceof AssembledSupertype ? nodeStorage.defaultVariantSubtype : undefined;
		return nodeStorage instanceof AssembledSupertype && arm !== undefined && continuesLine(nodeMap, storageKindOfRef(arm.node))
			? nodeStorage.subtypeNames
			: [];
	});
	return [...new Set([...direct, ...byDefault])].filter((kind) => kinds.has(kind));
}

export interface WhitespaceTrivia {
	readonly run: RegExp;
	readonly kindIdByText: ReadonlyMap<string, number>;
}

export function whitespaceTrivia(nodeMap: NodeMap): WhitespaceTrivia | undefined {
	const run = lexicalExtrasRun(nodeMap);
	if (run === undefined) return undefined;
	const kindIdByText = new Map<string, number>();
	for (const kind of whitespaceTriviaKinds(nodeMap)) {
		const node = nodeMap.nodes.get(kind);
		const nodeStorage = storageNodeOf(node);
		if (node === undefined || !(nodeStorage instanceof AssembledPunctuation) || node.kindId === undefined) {
			throw new Error(`trivia: whitespace kind '${kind}' has no literal and kind id`);
		}
		kindIdByText.set(nodeStorage.text, node.kindId);
	}
	return { run, kindIdByText };
}

export function lineTerminated(nodeMap: NodeMap, kind: string): boolean | undefined {
	let byKind = lineTerminatedByNodeMap.get(nodeMap);
	if (byKind === undefined) lineTerminatedByNodeMap.set(nodeMap, (byKind = new Map()));
	if (!byKind.has(kind)) byKind.set(kind, verdict(resolvedLineEnds(nodeMap, kind, new Set())));
	return byKind.get(kind);
}

type ResolvedLineEnd = 'open' | 'closed' | 'empty' | 'unknown';

export type LineEnd = 'open' | 'closed' | 'dedent' | 'empty' | { readonly symbol: string };

export function lineEndsOf(nodeMap: NodeMap, node: AssembledNode): readonly LineEnd[] {
	const { breaks } = lineEndingsOf(nodeMap);
	return storageNodeOf(node).endTerminals.map((terminal) => {
		if (terminal === 'empty' || 'symbol' in terminal) return terminal;
		if ('literal' in terminal) return terminal.literal === DEDENT_TEXT ? 'dedent' : 'closed';
		const opens = opensLineEnd(terminal.pattern, breaks);
		if (opens === undefined) {
			throw new Error(`model: kind '${node.kind}' pattern ${JSON.stringify(terminal.pattern)} uses regex syntax the pattern automaton does not read.`);
		}
		return opens ? 'open' : 'closed';
	});
}

function resolvedLineEnds(nodeMap: NodeMap, kind: string, seen: ReadonlySet<string>): ResolvedLineEnd[] {
	const node = nodeMap.nodes.get(kind);
	if (node === undefined || seen.has(kind)) return ['unknown'];
	const within = new Set([...seen, kind]);
	return lineEndsOf(nodeMap, node).flatMap((end) => (end === 'dedent' ? ['closed'] : typeof end === 'string' ? [end] : resolvedLineEnds(nodeMap, end.symbol, within)));
}

function verdict(ends: readonly ResolvedLineEnd[]): boolean | undefined {
	if (ends.includes('closed') || ends.includes('empty')) return false;
	if (ends.includes('unknown')) return undefined;
	return ends.length > 0;
}

const referenceWalker = new RuleWalker<RenderRule>();

export function stampTriviaInterior(nodeMap: NodeMap): void {
	const referencers = new Map<string, Set<string>>();
	for (const [kind, rule] of Object.entries(nodeMap.normalizedRules)) {
		referenceWalker.fold(rule, undefined, (_, r) => {
			for (const { name } of r.type === SUPERTYPE ? r.subtypes : r.type === SYMBOL ? [r] : [])
				if (name !== kind) referencers.set(name, (referencers.get(name) ?? new Set()).add(kind));
			return undefined;
		});
	}
	const interior = new Set(triviaKinds(nodeMap));
	for (let grew = true; grew; ) {
		grew = false;
		for (const [kind, from] of referencers) {
			if (interior.has(kind) || ![...from].every((referencer) => interior.has(referencer))) continue;
			interior.add(kind);
			grew = true;
		}
	}
	for (const kind of interior) {
		const node = nodeMap.nodes.get(kind);
		if (node !== undefined) node.triviaInterior = true;
	}
}

export interface EmptyForm {
	readonly typeName: string;
}

export interface InnerSideCtx extends AdmitsOnlyTightCtx {
	readonly nodeMap: NodeMap;
}

const NO_TIGHT = {};

function perRun<T>(cache: WeakMap<NodeMap, WeakMap<object, T>>, ctx: InnerSideCtx, compute: () => T): T {
	const byTight = cache.get(ctx.nodeMap) ?? new WeakMap<object, T>();
	cache.set(ctx.nodeMap, byTight);
	const key = ctx.tight ?? NO_TIGHT;
	if (!byTight.has(key)) byTight.set(key, compute());
	return byTight.get(key)!;
}

const innerKindsByRun = new WeakMap<NodeMap, WeakMap<object, ReadonlySet<string>>>();

export function innerKinds(ctx: InnerSideCtx): ReadonlySet<string> {
	return perRun(innerKindsByRun, ctx, () => {
		const kinds = new Set<string>();
		for (const [kind, node] of ctx.nodeMap.nodes) {
			const nodeStorage = storageNodeOf(node);
			if (nodeStorage instanceof AbstractAssembledCompound && nodeStorage.innerSite({ ...ctx, rules: ctx.nodeMap.normalizedRules }) !== undefined) kinds.add(kind);
		}
		return kinds;
	});
}

export function renderedInnerGap(node: AbstractAssembledCompound, ctx: InnerSideCtx): string | undefined {
	const gaps = { ...ctx, rules: ctx.nodeMap.normalizedRules };
	return node.innerSite(gaps)?.key ?? node.flagGap({ ...gaps, isFlag: (slot) => keywordPresenceKind(slot, ctx.nodeMap) !== null });
}

export function innerRegions(ctx: InnerSideCtx): ReadonlyMap<number, readonly string[]> {
	const regions = new Map<number, readonly string[]>();
	for (const node of ctx.nodeMap.nodes.values()) {
		const nodeStorage = storageNodeOf(node);
		const site = nodeStorage instanceof AbstractAssembledCompound ? nodeStorage.innerSite({ ...ctx, rules: ctx.nodeMap.normalizedRules }) : undefined;
		if (site === undefined || node.kindId === undefined) continue;
		const numbers = nodeStorage.slots.filter((slot) => resolveFieldStorageInfo(slot, ctx.nodeMap).kind === 'count').map((slot) => slot.storageKey);
		regions.set(node.kindId, site.slots.filter((key) => !numbers.includes(key)));
	}
	return new Map([...regions].sort(([a], [b]) => a - b));
}

const emptyFormsByRun = new WeakMap<NodeMap, WeakMap<object, ReadonlyMap<string, EmptyForm>>>();

export function emptyForms(ctx: InnerSideCtx): ReadonlyMap<string, EmptyForm> {
	return perRun(emptyFormsByRun, ctx, () => {
		const typeNames = new Set([...ctx.nodeMap.nodes.values()].map((node) => node.typeName));
		const forms = new Map<string, EmptyForm>();
		for (const [kind, node] of ctx.nodeMap.nodes) {
			if (!(storageNodeOf(node) instanceof AbstractAssembledCompound) || node.factoryName === undefined || !innerKinds(ctx).has(kind)) continue;
			const typeName = `Empty${surfaceNodeOf(node).typeName}`;
			if (typeNames.has(typeName)) throw emitShapeFailure({ code: 'trivia-empty-form-name-taken', message: `trivia: '${kind}' would name its empty form ${typeName}, which a kind already names` });
			forms.set(kind, { typeName });
		}
		return forms;
	});
}

const lineTerminatedKindsByNodeMap = new WeakMap<NodeMap, ReadonlySet<string>>();

export function lineTerminatedKinds(nodeMap: NodeMap): ReadonlySet<string> {
	const cached = lineTerminatedKindsByNodeMap.get(nodeMap);
	if (cached !== undefined) return cached;
	const outermost = outermostEnds(nodeMap, (kind) => lineTerminated(nodeMap, kind) === true);
	lineTerminatedKindsByNodeMap.set(nodeMap, outermost);
	return outermost;
}

export function lineBreakTerminated(nodeMap: NodeMap, kind: string): boolean {
	return endsInLineBreak(nodeMap, kind, new Set());
}

function endsInLineBreak(nodeMap: NodeMap, kind: string, seen: ReadonlySet<string>): boolean {
	const node = nodeMap.nodes.get(kind);
	if (node === undefined || seen.has(kind)) return false;
	if (node.externalRole === 'newline' || node.externalRole === 'dedent') return true;
	const within = new Set([...seen, kind]);
	const ends = lineEndsOf(nodeMap, node);
	return ends.length > 0 && ends.every((end) => end === 'dedent' || (typeof end !== 'string' && endsInLineBreak(nodeMap, end.symbol, within)));
}

const lineBreakTerminatedKindsByNodeMap = new WeakMap<NodeMap, ReadonlySet<string>>();

export function lineBreakTerminatedKinds(nodeMap: NodeMap): ReadonlySet<string> {
	const cached = lineBreakTerminatedKindsByNodeMap.get(nodeMap);
	if (cached !== undefined) return cached;
	const outermost = outermostEnds(nodeMap, (kind) => lineBreakTerminated(nodeMap, kind));
	lineBreakTerminatedKindsByNodeMap.set(nodeMap, outermost);
	return outermost;
}

function outermostEnds(nodeMap: NodeMap, holds: (kind: string) => boolean): ReadonlySet<string> {
	const holding = [...nodeMap.nodes.keys()].filter(holds);
	const ending = new Set<string>();
	const visit = (kind: string): void => {
		const node = nodeMap.nodes.get(kind);
		for (const end of node === undefined ? [] : lineEndsOf(nodeMap, node)) {
			if (typeof end === 'string' || ending.has(end.symbol)) continue;
			ending.add(end.symbol);
			visit(end.symbol);
		}
	};
	holding.forEach(visit);
	return new Set(holding.filter((kind) => !ending.has(kind)));
}
