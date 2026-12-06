import type { NodeMap } from '../types.ts';
import { emitShapeFailure } from '../diagnostics/emit-diagnostics.ts';
import {
	storageNodeOf,
	AbstractAssembledCompound,
	AssembledPattern,
	AssembledPolymorph,
	type AssembledNode,
	type FullFormAffix,
	AssembledPunctuation,
	AssembledSupertype,
	isNodeRef,
	storageKindOfRef,
	type AdmitsOnlyTightCtx
} from './node-map.ts';
import { leadingRegex } from './leaf-pattern.ts';
import { endsWithLineBreak, opensLineEnd, patternDfa, requiresNonSpace } from './pattern-automaton.ts';
import { lineEndingsOf } from './line-endings.ts';
import { declaresWhitespace, depthMembersOf, layoutSymbolsOf } from './layout-kinds.ts';
import { escapeRegexLiteral } from '../../util/word-matcher.ts';
import { SYMBOL } from '../../types/rule-types.ts'; // @rule-type-consts
import { extrasClosure } from '../../dsl/extras.ts';
import { DEDENT_TEXT, isDepthText } from '../../dsl/primitives/spacing.ts';
import { admitsWhitespaceMember } from '../../dsl/whitespace.ts';
import { ruleListParts } from '../../dsl/rule-patterns.ts';
import { RuleWalker } from '../../dsl/rule-walker.ts';
import type { RenderRule } from '../../types/rule.ts';

const triviaKindsByNodeMap = new WeakMap<NodeMap, ReadonlySet<string>>();
export const COMMENT_IR_KEY = 'comment';

export interface TriviaSibling {
	readonly lead: RegExp;
	readonly texts?: readonly string[];
	readonly builder: string;
}

export type LeadAlternative = { readonly literal: string } | { readonly pattern: string };

export interface TriviaForm {
	readonly kind: string;
	readonly open: string;
	readonly close: string;
	readonly coercer: string;
	readonly siblings: readonly TriviaSibling[];
}

export function defaultTriviaForm(nodeMap: NodeMap): TriviaForm | undefined {
	const comment = [...nodeMap.nodes.values()].find((node) => node.irKey === COMMENT_IR_KEY);
	if (comment === undefined) return undefined;
	const commentStorage = storageNodeOf(comment);
	const defaultRef =
		commentStorage instanceof AssembledSupertype
			? commentStorage.subtypes.filter(isNodeRef).find((ref) => ref.default === true)
			: undefined;
	const arm = defaultRef === undefined ? comment : nodeMap.nodes.get(storageKindOfRef(defaultRef.node));
	const armStorage = storageNodeOf(arm);
	if (arm === undefined || !(armStorage instanceof AbstractAssembledCompound) || armStorage.fullForm === undefined) {
		throw emitShapeFailure({ code: 'trivia-comment-default-invalid', message: `trivia: ir.${COMMENT_IR_KEY} has no default arm with a full form to take delimiters from` });
	}
	const fullForm = armStorage.fullForm;
	const fixedText = (affix: FullFormAffix): string => {
		const [text] = affix.texts;
		if (text === undefined || affix.texts.length !== 1)
			throw emitShapeFailure({ code: 'trivia-comment-default-invalid', message: `trivia: the default comment kind '${arm.kind}' has a spelled delimiter` });
		return text;
	};
	if (arm.fromFunctionName === undefined)
		throw emitShapeFailure({ code: 'trivia-comment-default-invalid', message: `trivia: the default comment kind '${arm.kind}' has no coercer` });
	return {
		kind: arm.kind,
		open: fixedText(fullForm.open),
		close: fixedText(fullForm.close),
		coercer: arm.fromFunctionName,
		siblings: siblingLeads(nodeMap, arm)
	};
}

export interface SpelledTriviaForm {
	readonly kind: string;
	readonly opens: readonly string[];
	readonly closes: readonly string[];
}

export type SpelledTriviaTable = { readonly forms: readonly SpelledTriviaForm[] } | { readonly reason: string };

export function spelledTriviaTable(nodeMap: NodeMap): SpelledTriviaTable | undefined {
	const comment = [...nodeMap.nodes.values()].find((node) => node.irKey === COMMENT_IR_KEY);
	if (comment === undefined) return undefined;
	const commentStorage = storageNodeOf(comment);
	if (!(commentStorage instanceof AssembledSupertype)) return { reason: `ir.${COMMENT_IR_KEY} is one kind, '${comment.kind}'` };
	const forms = commentStorage.subtypes.filter(isNodeRef).flatMap((ref): SpelledTriviaForm[] => {
		const arm = nodeMap.nodes.get(storageKindOfRef(ref.node));
		const armStorage = storageNodeOf(arm);
		const form = armStorage instanceof AbstractAssembledCompound ? armStorage.fullForm : undefined;
		if (arm === undefined || form === undefined) return [];
		return [{ kind: arm.kind, opens: form.open.texts, closes: form.close.texts }];
	});
	if (forms.length < 2) return { reason: `fewer than two kinds of ir.${COMMENT_IR_KEY} have a fixed spelling` };
	const clash = spelledFormsClash(forms);
	if (clash !== undefined) return { reason: clash };
	const longest = (form: SpelledTriviaForm): number => Math.max(...form.opens.map((open) => open.length));
	return { forms: [...forms].sort((a, b) => longest(b) - longest(a) || (a.kind < b.kind ? -1 : 1)) };
}

export function spelledFormsClash(forms: readonly SpelledTriviaForm[]): string | undefined {
	for (const [index, a] of forms.entries()) {
		for (const b of forms.slice(index + 1)) {
			for (const open of a.opens) {
				const other = b.opens.find((text) => open === '' || text === '' || open.startsWith(text) || text.startsWith(open));
				if (other !== undefined) {
					return `'${a.kind}' (${JSON.stringify(open)}) and '${b.kind}' (${JSON.stringify(other)}) are not told apart by how they open`;
				}
			}
		}
	}
	return undefined;
}

export function siblingLeads(nodeMap: NodeMap, node: AssembledNode): TriviaSibling[] {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AssembledPolymorph)) return [];
	return nodeStorage.arms.flatMap((ref) => {
		if (ref.type !== SYMBOL || ref.annotations?.default === true) return [];
		const arm = nodeMap.nodes.get(ref.name);
		if (arm?.builderPath === undefined) throw emitShapeFailure({ code: 'trivia-arm-without-builder', message: `trivia: '${node.kind}' arm '${ref.name}' has no builder` });
		const leads = leadSources(nodeMap, ref.name, new Set());
		const sources = leads.map((lead) => ('literal' in lead ? escapeRegexLiteral(lead.literal) : `(?:${lead.pattern})`));
		const texts = leads.flatMap((lead) => ('literal' in lead ? [lead.literal] : []));
		return [
			{
				lead: leadingRegex(ref.name, sources.join('|')),
				...(texts.length === leads.length ? { texts } : {}),
				builder: `ir.${arm.builderPath.join('.')}`
			}
		];
	});
}

function leadSources(nodeMap: NodeMap, kind: string, seen: ReadonlySet<string>): LeadAlternative[] {
	const node = nodeMap.nodes.get(kind);
	if (node === undefined || seen.has(kind)) throw emitShapeFailure({ code: 'trivia-start-unreadable', message: `trivia: cannot read how '${kind}' starts` });
	const within = new Set([...seen, kind]);
	return storageNodeOf(node).leadingTerminals.flatMap((terminal) => {
		if (terminal === 'empty') throw emitShapeFailure({ code: 'trivia-can-start-empty', message: `trivia: '${kind}' can start empty, so any text could read as it` });
		if ('symbol' in terminal) return leadSources(nodeMap, terminal.symbol, within);
		return ['literal' in terminal ? { literal: terminal.literal } : { pattern: terminal.pattern }];
	});
}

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

function continuesLine(nodeMap: NodeMap, kind: string): boolean {
	const nodeStorage = storageNodeOf(nodeMap.nodes.get(kind));
	if (!(nodeStorage instanceof AssembledPattern) || nodeStorage.textPattern === undefined) return false;
	const dfa = patternDfa(nodeStorage.textPattern);
	const { breaks, whitespace } = lineEndingsOf(nodeMap);
	return dfa !== undefined && requiresNonSpace(dfa, whitespace) && endsWithLineBreak(dfa, breaks.chars);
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
	for (const [kind, rule] of Object.entries(nodeMap.normalizedRules ?? {})) {
		referenceWalker.fold(rule, undefined, (_, r) => {
			if (r.type === SYMBOL && r.name !== kind) referencers.set(r.name, (referencers.get(r.name) ?? new Set()).add(kind));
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
			if (nodeStorage instanceof AbstractAssembledCompound && nodeStorage.innerSite(ctx) !== undefined) kinds.add(kind);
		}
		return kinds;
	});
}

export function innerRegions(ctx: InnerSideCtx): ReadonlyMap<number, readonly string[]> {
	const regions = new Map<number, readonly string[]>();
	for (const node of ctx.nodeMap.nodes.values()) {
		const nodeStorage = storageNodeOf(node);
		const site = nodeStorage instanceof AbstractAssembledCompound ? nodeStorage.innerSite(ctx) : undefined;
		if (site !== undefined && node.kindId !== undefined) regions.set(node.kindId, site.slots);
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
			const typeName = `Empty${node.typeName}`;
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
