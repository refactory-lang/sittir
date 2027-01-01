import type { TextKindCheck } from '@semmetree/model/from';
import type { NodeMap } from '../types.ts';
import { emitShapeFailure } from '../diagnostics/emit-diagnostics.ts';
import { matchesWordShape } from '../../util/word-matcher.ts';
import {
	AssembledAlias,
	AssembledEnum,
	AssembledKeyword,
	AssembledLexedPattern,
	AssembledList,
	AssembledPattern,
	isAuthoredCompound,
	isBuilderTextLeaf,
	isDelimiterToken,
	isFixedTextLeaf,
	isFoldedCopy,
	isNodeRef,
	isPatternLeaf,
	canonicalSeparatedListField,
	storageKindOfRef,
	storageNodeOf,
	type AssembledNode,
	type AssembledNonterminal,
	type NodeBackedRef
} from './node-map.ts';
import { anchoredLeafRegex } from './leaf-pattern.ts';
import { interiorOf, type NodeInterior } from './interior.ts';
import { enumArmsOf } from './field-storage.ts';
import { findKindEntry, type KindEnumEntry } from './kind-discriminant.ts';
import { armsOf, type ResolvedArms, bareContentSlot, bareSlotKinds, kindsTakenAlone, kindsTakenAsItem, kindsTakenByDefault, slotResolverKinds, takersAt } from './from.ts';
import { classifyFactoryEmission, forwardedTargetKind, lexedContentSlot, soleSlotFacts } from './shared.ts';
import { slotKindNames } from './slot-kinds.ts';

export function isAffixedLeaf(node: AssembledNode | undefined): boolean {
	if (node === undefined || lexedContentSlot(node) === undefined) return false;
	const tree = (storageNodeOf(node) as AssembledLexedPattern).interiorTree;
	return !('rootType' in tree) && tree.some((member) => 'lit' in member);
}

export function keywordAliasContent(
	node: AssembledNode,
	nodeMap: NodeMap
): { readonly ref: NodeBackedRef; readonly text: string } | undefined {
	if (node.modelType !== 'supertypeEnvelope' || node.slots.length !== 1) return undefined;
	const values = node.slots[0]!.values;
	const only = values.length === 1 ? values[0]! : undefined;
	if (only === undefined || !isNodeRef(only)) return undefined;
	const resolvedNode = nodeMap.nodes.get(storageKindOfRef(only.node));
	const resolved = resolvedNode === undefined ? undefined : storageNodeOf(resolvedNode);
	return resolved !== undefined && resolved.modelType === 'keyword' && isFixedTextLeaf(resolved)
		? { ref: only, text: resolved.text }
		: undefined;
}

export function wordConstructibleText(node: AssembledNode, nodeMap: NodeMap): string | undefined {
	const nodeStorage = storageNodeOf(node);
	if (!isAuthoredCompound(nodeStorage)) return undefined;
	const text = nodeStorage.keywordConstructibleText ?? keywordAliasContent(node, nodeMap)?.text;
	return text !== undefined && matchesWordShape(text, nodeMap.wordMatcher) ? text : undefined;
}

export function stringConstructibleTexts(kind: string, nodeMap: NodeMap): string[] {
	const node = nodeMap.nodes.get(kind);
	if (node === undefined) return [];
	const isWord = (t: string | undefined): t is string => t !== undefined && matchesWordShape(t, nodeMap.wordMatcher);
	const nodeStorage = storageNodeOf(node);
	if (nodeStorage instanceof AssembledKeyword) return isWord(nodeStorage.text) ? [nodeStorage.text] : [];
	if (!isAuthoredCompound(node)) return [];
	const own = wordConstructibleText(node, nodeMap);
	if (own !== undefined) return [own];
	const facts = soleSlotFacts(node, nodeMap);
	if (facts === null || facts.multiple) return [];
	const out: string[] = [];
	for (const k of slotKindNames(facts.slot)) {
		const child = nodeMap.nodes.get(k);
		const childStorage = child === undefined ? undefined : storageNodeOf(child);
		if (childStorage instanceof AssembledKeyword && isWord(childStorage.text)) out.push(childStorage.text);
		else if (child !== undefined && isAuthoredCompound(child)) {
			const t = wordConstructibleText(child, nodeMap);
			if (t !== undefined) out.push(t);
		}
	}
	return out;
}

export function listViewTarget(
	node: AssembledNode,
	nodeMap: NodeMap
): { readonly owner?: AssembledNonterminal; readonly list: AssembledList | AssembledAlias<AssembledList> } | undefined {
	if (node.foldedInto !== undefined) return undefined;
	if (storageNodeOf(node) instanceof AssembledList) return { list: node as AssembledList | AssembledAlias<AssembledList> };
	const target = forwardedTargetKind(node, nodeMap);
	const list = target === null ? undefined : nodeMap.nodes.get(target);
	const owner = 'soleSlot' in node ? (node as { soleSlot?: AssembledNonterminal }).soleSlot : undefined;
	return storageNodeOf(list) instanceof AssembledList && owner !== undefined ? { owner, list: list as AssembledList | AssembledAlias<AssembledList> } : undefined;
}

export function itemsSlotOf(kind: AssembledNode, nodeMap: NodeMap): { readonly holder: AssembledNode; readonly slot: AssembledNonterminal } | undefined {
	const list = listViewTarget(kind, nodeMap)?.list;
	if (list !== undefined) return { holder: list, slot: canonicalSeparatedListField(storageNodeOf(list)) };
	const sole = soleSlotFacts(kind, nodeMap);
	return sole?.multiple === true ? { holder: kind, slot: sole.slot } : undefined;
}

export function isListKind(kind: AssembledNode, nodeMap: NodeMap): boolean {
	return kind.rawFactoryName !== undefined && listViewTarget(kind, nodeMap) !== undefined;
}

function isLeafRegistryKind(kind: string, node: AssembledNode): boolean {
	if (!node.rawFactoryName) return false;
	return storageNodeOf(node) instanceof AssembledEnum || isBuilderTextLeaf(node) || storageNodeOf(node) instanceof AssembledPattern;
}

function forwardsBareString(kind: string, nodeMap: NodeMap, seen: ReadonlySet<string> = new Set()): boolean {
	if (seen.has(kind)) return false;
	const admitted = bareSlotKinds(kind, nodeMap);
	if (admitted === undefined || admitted.length !== 1) return false;
	const only = admitted[0]!;
	const node = nodeMap.nodes.get(only);
	if (node !== undefined && isLeafRegistryKind(only, node)) return true;
	return forwardsBareString(only, nodeMap, new Set([...seen, kind]));
}

export type TextLeafForm =
	| { readonly form: 'fixed' }
	| { readonly form: 'affixed' }
	| { readonly form: 'interior'; readonly interior: NodeInterior }
	| { readonly form: 'pattern'; readonly pattern: RegExp | undefined };

export function textLeafForm(kind: string, node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): TextLeafForm | undefined {
	if (nodeMap.layout.has(kind) || classifyFactoryEmission(kind, node, { nodeMap, kindEntries }) !== 'emit' || isDelimiterToken(node)) return undefined;
	if (isBuilderTextLeaf(node)) return { form: 'fixed' };
	if (isAffixedLeaf(node)) return { form: 'affixed' };
	const interior = interiorOf(node);
	if (interior !== undefined) return { form: 'interior', interior };
	if (isPatternLeaf(node)) return { form: 'pattern', pattern: anchoredLeafRegex(kind, storageNodeOf(node).textPattern) };
	return undefined;
}

export function textCheckOf(kind: string, node: AssembledNode, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): TextKindCheck | undefined {
	const form = textLeafForm(kind, node, nodeMap, kindEntries);
	switch (form?.form) {
		case 'fixed':
			return { kind, values: [storageNodeOf(node as AssembledKeyword).text] };
		case 'interior':
			return { kind, pattern: new RegExp(form.interior.regex, 'su') };
		case 'pattern':
			return form.pattern === undefined ? undefined : { kind, pattern: form.pattern };
		default:
			return undefined;
	}
}

const rankedByNodeMap = new WeakMap<NodeMap, readonly TextKindCheck[]>();

export function rankedTextChecks(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): readonly TextKindCheck[] {
	const known = rankedByNodeMap.get(nodeMap);
	if (known !== undefined) return known;
	const ranked = [...nodeMap.nodes].flatMap(([kind, node]) => {
		const check = textCheckOf(kind, node, nodeMap, kindEntries);
		return check === undefined ? [] : [{ check, rank: findKindEntry(kindEntries, kind)?.lexicalRank ?? Number.POSITIVE_INFINITY }];
	});
	const checks = ranked.sort((a, b) => (a.rank === b.rank ? 0 : a.rank < b.rank ? -1 : 1)).map(({ check }) => check);
	rankedByNodeMap.set(nodeMap, checks);
	return checks;
}

export interface BareTextTables {
	readonly keywordBranches: readonly { readonly kind: string; readonly text: string }[];
	readonly stringCapable: readonly string[];
}

const tablesCache = new WeakMap<NodeMap, BareTextTables>();

export function bareTextTables(nodeMap: NodeMap): BareTextTables {
	const held = tablesCache.get(nodeMap);
	if (held !== undefined) return held;
	const keywordBranches: { kind: string; text: string }[] = [];
	const stringCapable: string[] = [];
	for (const [kind, node] of nodeMap.nodes) {
		if (!isAuthoredCompound(node)) continue;
		const own = wordConstructibleText(node, nodeMap);
		if (own !== undefined && node.rawFactoryName !== undefined) keywordBranches.push({ kind, text: own });
		else if (node.fromFunctionName !== undefined && stringConstructibleTexts(kind, nodeMap).length > 0) stringCapable.push(kind);
	}
	for (const [kind, node] of nodeMap.nodes) {
		if (node.bareAccepts === undefined) continue;
		if (!stringCapable.includes(kind) && forwardsBareString(kind, nodeMap)) stringCapable.push(kind);
	}
	const byText = new Map<string, string>();
	for (const { kind, text } of keywordBranches) {
		const prior = byText.get(text);
		if (prior !== undefined)
			throw emitShapeFailure({
				code: 'keyword-text-ambiguous',
				ownerKind: kind,
				message: `keyword text ${JSON.stringify(text)} builds both '${prior}' and '${kind}'; a bare keyword must name one branch`,
				details: { text, kinds: [prior, kind] }
			});
		byText.set(text, kind);
	}
	const tables = { keywordBranches, stringCapable };
	tablesCache.set(nodeMap, tables);
	return tables;
}

interface RouteCtx {
	readonly nodeMap: NodeMap;
	readonly ranked: readonly TextKindCheck[];
	readonly textKinds: ReadonlySet<string>;
	readonly accepting: Map<string, readonly string[]>;
	readonly keywordByText: ReadonlyMap<string, string>;
	readonly stringCapable: ReadonlySet<string>;
	readonly deep: Map<string, ReadonlySet<string>>;
}

function takesFrom(kind: string, nodeMap: NodeMap): boolean {
	return nodeMap.nodes.get(kind)?.fromFunctionName !== undefined;
}

function takesTextThrough(kind: string, nodeMap: NodeMap): boolean {
	return (nodeMap.nodes.get(kind)?.textLeavesThrough.length ?? 0) > 0 && takesFrom(kind, nodeMap);
}

function viaKindsAt(slot: AssembledNonterminal, ctx: RouteCtx): readonly string[] {
	const { leafKinds, branchKinds } = slotResolverKinds(slot, ctx.nodeMap);
	const kinds = [...leafKinds, ...branchKinds];
	if (kinds.length === 1) return branchKinds.length === 1 && takesFrom(branchKinds[0]!, ctx.nodeMap) ? branchKinds : [];
	const envelopes = kinds.filter((kind) => takesTextThrough(kind, ctx.nodeMap));
	return [...new Set([...envelopes, ...branchKinds.filter((kind) => ctx.stringCapable.has(kind)), ...leafArmsAt(slot, ctx.textKinds, ctx.nodeMap)])];
}

function deepMemberTexts(kind: string, ctx: RouteCtx, seen: ReadonlySet<string> = new Set()): ReadonlySet<string> {
	const held = ctx.deep.get(kind);
	if (held !== undefined) return held;
	const texts = new Set<string>();
	if (seen.has(kind)) return texts;
	const node = ctx.nodeMap.nodes.get(kind);
	const slot = node === undefined ? undefined : bareContentSlot(node, ctx.nodeMap);
	if (slot !== undefined) {
		for (const text of enumArmsOf(slot, ctx.nodeMap).memberTexts) texts.add(text);
		for (const via of viaKindsAt(slot, ctx)) for (const text of deepMemberTexts(via, ctx, new Set([...seen, kind]))) texts.add(text);
	}
	if (seen.size === 0) ctx.deep.set(kind, texts);
	return texts;
}

function acceptingLeaves(text: string, ctx: RouteCtx): readonly string[] {
	let held = ctx.accepting.get(text);
	if (held === undefined) {
		held = ctx.ranked.filter((check) => (check.values !== undefined ? check.values.includes(text) : check.pattern?.test(text) === true)).map((check) => check.kind);
		ctx.accepting.set(text, held);
	}
	return held;
}

export interface TextRoute {
	readonly kind: string;
	readonly via: boolean;
}

function routeOfText(text: string, arms: ResolvedArms, takers: ReadonlyMap<string, string | undefined>, ctx: RouteCtx): TextRoute | undefined {
	const { leafKinds, branchKinds } = arms;
	const kinds = [...leafKinds, ...branchKinds];
	if (kinds.length === 1) return { kind: kinds[0]!, via: branchKinds.length === 1 && takesFrom(branchKinds[0]!, ctx.nodeMap) };
	for (const leaf of acceptingLeaves(text, ctx)) {
		if (kinds.includes(leaf)) return { kind: leaf, via: false };
		const envelope = kinds.find((kind) => ctx.nodeMap.nodes.get(kind)?.textLeavesThrough.includes(leaf) === true && takesFrom(kind, ctx.nodeMap));
		if (envelope !== undefined) return { kind: envelope, via: true };
	}
	const keyword = ctx.keywordByText.get(text);
	if (keyword !== undefined && branchKinds.includes(keyword)) return { kind: keyword, via: false };
	const taker = textArmOf(arms, ctx.stringCapable, ctx.nodeMap) ?? takers.get(acceptingLeaves(text, ctx).find((leaf) => takers.has(leaf)) ?? '');
	return taker === undefined ? undefined : { kind: taker, via: true };
}

function holdsWord(leafKinds: readonly string[], nodeMap: NodeMap): boolean {
	return nodeMap.word != null && leafKinds.includes(nodeMap.word);
}

export interface TextTaker {
	readonly leaf: string;
	readonly taker: string | undefined;
}

export function textTakersAt(slot: AssembledNonterminal, leaves: Iterable<string>, nodeMap: NodeMap): readonly TextTaker[] {
	const { leafKinds, branchKinds, defaultArm, list } = armsOf(slot, nodeMap);
	if (holdsWord(leafKinds, nodeMap)) return [];
	const own = new Set([...leafKinds, ...branchKinds]);
	const alone = kindsTakenAlone(nodeMap);
	const coerces = (kind: string): boolean => takesFrom(kind, nodeMap) && !isFoldedCopy(nodeMap.nodes.get(kind));
	const byDefault = defaultArm !== undefined && coerces(defaultArm) ? kindsTakenByDefault(defaultArm, nodeMap) : undefined;
	const asItem = list !== undefined && coerces(list) ? kindsTakenAsItem(list, nodeMap) : undefined;
	const takerOf = (leaf: string): TextTaker | undefined => {
		const arms = branchKinds.filter((kind) => alone.get(kind)?.has(leaf) === true && coerces(kind));
		if (arms.length === 1) return { leaf, taker: arms[0] };
		if (byDefault?.has(leaf) === true) return { leaf, taker: defaultArm };
		if (asItem?.has(leaf) === true) return { leaf, taker: list };
		return arms.length === 0 ? undefined : { leaf, taker: undefined };
	};
	const placed = takersAt(slot, nodeMap);
	const nameTaker = nodeMap.word == null || own.has(nodeMap.word) || takerOf(nodeMap.word) !== undefined ? undefined : placed.get(nodeMap.word);
	const takesNames = nameTaker !== undefined && coerces(nameTaker);
	return [...leaves].flatMap((leaf): readonly TextTaker[] => {
		if (own.has(leaf)) return [];
		const found = takerOf(leaf);
		if (found !== undefined) return [found];
		return takesNames && placed.has(leaf) ? [{ leaf, taker: leaf === nodeMap.word ? nameTaker : undefined }] : [];
	});
}

function leafArmsAt(slot: AssembledNonterminal, textKinds: ReadonlySet<string>, nodeMap: NodeMap): readonly string[] {
	const takers = new Set(textTakersAt(slot, textKinds, nodeMap).map(({ taker }) => taker));
	return slotResolverKinds(slot, nodeMap).branchKinds.filter((kind) => takers.has(kind));
}

function textArmOf({ branchKinds, defaultArm }: ResolvedArms, stringCapable: ReadonlySet<string>, nodeMap: NodeMap): string | undefined {
	const candidates = branchKinds.filter((kind) => stringCapable.has(kind));
	const target = candidates.length === 1 && branchKinds.length === 1 ? candidates[0] : defaultArm !== undefined && candidates.includes(defaultArm) ? defaultArm : undefined;
	return target !== undefined && takesFrom(target, nodeMap) ? target : undefined;
}

export interface SlotTextKinds {
	readonly leaves: readonly string[];
	readonly keywords: BareTextTables['keywordBranches'];
	readonly arm: string | undefined;
	readonly leafArms: readonly string[];
}

export function slotTextKinds(slot: AssembledNonterminal, textKinds: ReadonlySet<string>, nodeMap: NodeMap): SlotTextKinds {
	const arms = armsOf(slot, nodeMap);
	const { leafKinds, branchKinds } = arms;
	const { keywordBranches, stringCapable } = bareTextTables(nodeMap);
	const leaves = [...leafKinds, ...branchKinds.filter((kind) => textKinds.has(kind) || takesTextThrough(kind, nodeMap))];
	return {
		leaves,
		keywords: keywordBranches.filter(({ kind, text }) => branchKinds.includes(kind) && slot.reservedWords?.includes(text) !== true),
		arm: textArmOf(arms, new Set(stringCapable), nodeMap),
		leafArms: leafArmsAt(slot, textKinds, nodeMap).filter((kind) => !leaves.includes(kind))
	};
}

const routeCtxs = new WeakMap<NodeMap, RouteCtx>();

function routeCtxOf(nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): RouteCtx {
	const held = routeCtxs.get(nodeMap);
	if (held !== undefined) return held;
	const tables = bareTextTables(nodeMap);
	const ranked = rankedTextChecks(nodeMap, kindEntries);
	const ctx: RouteCtx = {
		nodeMap,
		ranked,
		textKinds: new Set(ranked.map((check) => check.kind)),
		accepting: new Map(),
		keywordByText: new Map(tables.keywordBranches.map(({ kind, text }) => [text, kind])),
		stringCapable: new Set(tables.stringCapable),
		deep: new Map()
	};
	routeCtxs.set(nodeMap, ctx);
	return ctx;
}

export function textRoutesAt(slot: AssembledNonterminal, texts: Iterable<string>, { nodeMap, kindEntries }: { readonly nodeMap: NodeMap; readonly kindEntries: readonly KindEnumEntry[] }): ReadonlyMap<string, TextRoute> {
	const ctx = routeCtxOf(nodeMap, kindEntries);
	const arms = armsOf(slot, nodeMap);
	const takers = new Map(textTakersAt(slot, ctx.textKinds, nodeMap).map(({ leaf, taker }) => [leaf, taker]));
	return new Map(
		[...texts].flatMap((text) => {
			const route = routeOfText(text, arms, takers, ctx);
			return route === undefined ? [] : [[text, route] as const];
		})
	);
}

export function stampBareRoutes(slots: Iterable<AssembledNonterminal>, nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): void {
	for (const slot of slots) {
		slot.stampBareRoutes(() => {
			const ctx = routeCtxOf(nodeMap, kindEntries);
			const texts = new Set(viaKindsAt(slot, ctx).flatMap((via) => [...deepMemberTexts(via, ctx)]));
			if (texts.size === 0) return new Map();
			return new Map([...textRoutesAt(slot, texts, { nodeMap, kindEntries })].flatMap(([text, { kind, via }]) => (via ? [[text, kind] as const] : [])));
		});
	}
}
