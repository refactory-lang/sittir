import type { NodeMap } from '../compiler/types.ts';
import { assertNever } from '../polymorph-variant.ts';
import { emitShapeFailure, emitShapeFailures, type EmitShapeFailure } from '../compiler/diagnostics/emit-diagnostics.ts';
import { isParserHiddenKind } from '../dsl/symbol-table.ts';
import type { AssembledAlias, AssembledNonterminal, AssembledNode } from '../compiler/model/node-map.ts';
import type { ModelType } from '@semmetree/model/node-model-members';
import {
	AbstractAssembledCompound, AssembledLexedPattern,
	AssembledSupertypeEnvelope,
	AssembledList,
	AssembledSupertype,
	displayIdsOf,
	concreteKindsOf,
	fixedTextOfKind,
	isFixedTextLeaf,
	isNodeRef,
	kindIdText,
	storageNodeOf,	storageTargetOf
} from '../compiler/model/node-map.ts';
import { findKindEntry, type KindEnumEntry } from '../compiler/model/kind-discriminant.ts';
import { DEDENT_TEXT, INDENT_TEXT } from '@semmetree/model/spacing';
import { foldedTokens, kindConstants } from './kind-id-rust.ts';
import { fieldConstName } from './field-id-rust.ts';
import { queryRoutesOf } from './client-utils.ts';
import { canonicalSeparatedListField, fieldTypeComponents, slotDropKindIds } from './shared.ts';
import { isTextLeaf } from '../compiler/model/shared.ts';
import { carriageReturnKinds } from '../compiler/model/trivia.ts';
import { affixedInterior } from './interior.ts';
import { interiorOf } from '../compiler/model/interior.ts';
import { ruleListParts } from '../dsl/rule-patterns.ts';
import type { RustArgumentInput } from './inputs/render-module.ts';
import { rustArg } from './rust-arguments.ts';
import { STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts

import { DECIDED_STAMP, type NodeSlotShape } from './render-module.ts';
import { slotKindNames } from '../compiler/model/slot-kinds.ts';
import { rustFieldIdent } from '../util/rust-identifier.ts';

const SCALAR_STORAGE: ReadonlySet<string> = new Set(['boolean', 'kindEnum', 'mixedEnum']);

function isKindIdStorage(slot: AssembledNonterminal): boolean {
	return slot.storageInfo?.kind === 'kindEnum' || slot.storageInfo?.kind === 'mixedEnum';
}

function isScalarStorage(slot: AssembledNonterminal): boolean {
	const info = slot.storageInfo;
	return info !== undefined && SCALAR_STORAGE.has(info.kind) && info.enumKindsById.size > 0;
}

export interface NodeLiteral {
	readonly kind: string;
	readonly text: string;
	readonly resolvedKindId?: number;
	readonly immediate?: boolean;
	readonly enumKind?: string;
	readonly owner?: string;
	readonly slot?: string;
	readonly storesKindId?: boolean;
}

export interface NodeProjection {
	readonly nodes: readonly AssembledNode[];
	readonly literals: readonly NodeLiteral[];
	readonly nodeKinds: ReadonlySet<string>;
	readonly wireIds: ReadonlyMap<string, readonly number[]>;
}

export function collectNodeProjection(nodeMap: NodeMap): NodeProjection {
	const nodes = collectNodeNodes(nodeMap);
	const nodeKinds = new Set(nodes.map((node) => node.kind));
	const { literals, wireIds } = collectNodeLiterals(nodes, nodeMap, nodeKinds);
	return { nodes, literals, nodeKinds, wireIds };
}

function collectNodeNodes(nodeMap: NodeMap): AssembledNode[] {
	const nodes: AssembledNode[] = [];
	const seenTypeNames = supertypeNodeTypeNames(nodeMap);
	for (const [, node] of nodeMap.nodes) {
		if (!isConcreteNodeNode(node) || node.foldedInto !== undefined) continue;
		if (seenTypeNames.has(node.typeName)) continue;
		seenTypeNames.add(node.typeName);
		nodes.push(node);
	}
	return nodes;
}

function isConcreteNodeNode(node: AssembledNode, modelType: ModelType = node.modelType): boolean {
	switch (modelType) {
		case 'pattern':
		case 'keyword':
		case 'punctuation':
		case 'enum':
		case 'list':
		case 'branch':
		case 'lexedPattern':
		case 'envelope':
		case 'polymorph':
		case 'supertypeEnvelope':
			return true;
		case 'supertype':
			return false;
		case 'alias':
			return isConcreteNodeNode(node, (node as AssembledAlias).storageNode.modelType);
		default:
			return assertNever(modelType);
	}
}

function collectNodeLiterals(
	nodes: readonly AssembledNode[],
	nodeMap: NodeMap,
	nodeKinds: ReadonlySet<string>
): { literals: NodeLiteral[]; wireIds: Map<string, number[]> } {
	const literals: NodeLiteral[] = [];
	const wireIds = new Map<string, number[]>();
	const seen = new Set<string>();
	const add = (literal: NodeLiteral, skipIfNodeKind: boolean): void => {
		if (literal.resolvedKindId !== undefined) {
			const ids = wireIds.get(literal.kind);
			if (ids === undefined) wireIds.set(literal.kind, [literal.resolvedKindId]);
			else if (!ids.includes(literal.resolvedKindId)) ids.push(literal.resolvedKindId);
		}
		if (skipIfNodeKind && nodeKinds.has(literal.kind)) return;
		const key = `${literal.kind}\0${literal.text}`;
		if (seen.has(key)) return;
		seen.add(key);
		literals.push(literal);
	};

	for (const node of nodes) {
		for (const field of storageNodeOf(node).slots) {
			for (const { literal, fromKind } of fieldNodeLiterals(field, nodeMap)) add({ ...literal, owner: node.kind, slot: field.name, storesKindId: isKindIdStorage(field) }, fromKind);
		}
	}
	return { literals, wireIds };
}

function fieldNodeLiterals(
	field: AssembledNonterminal,
	nodeMap: NodeMap
): Array<{ literal: NodeLiteral; fromKind: boolean }> {
	return fieldTypeComponents(field, nodeMap).flatMap(
		(component): Array<{ literal: NodeLiteral; fromKind: boolean }> => {
			if (component.kind === 'literal') {
				return [
					{
						literal: {
							kind: component.rawKind ?? component.value,
							text: component.value,
							resolvedKindId: component.resolvedKindId,
							immediate: component.immediate
						},
						fromKind: false
					}
				];
			}
			const literal = terminalNodeLiteralForKind(component.rawKind, nodeMap);
			return literal === undefined ? [] : [{ literal, fromKind: true }];
		}
	);
}

function supertypeNodeTypeNames(nodeMap: NodeMap): Set<string> {
	const names = new Set<string>();
	for (const [, node] of nodeMap.nodes) {
		if (storageNodeOf(node) instanceof AssembledSupertype) names.add(node.typeName);
	}
	return names;
}

function terminalNodeLiteralForKind(kind: string, nodeMap: NodeMap): NodeLiteral | undefined {
	const node = nodeMap.nodes.get(kind);
	if (node === undefined) return undefined;
	const target = storageTargetOf(node, nodeMap);
	const targetStorage = storageNodeOf(target);
	if (!isFixedTextLeaf(targetStorage)) return undefined;
	return { kind, text: targetStorage.text, resolvedKindId: targetStorage.resolvedKindId };
}

export function displayClaimedIds(nodeMap: NodeMap): ReadonlySet<number> {
	return new Set(
		[...nodeMap.nodes.values()].flatMap((node) =>
			node.modelType === 'alias' ? (node.kindId === undefined ? [] : [node.kindId]) : node.modelType === 'supertypeEnvelope' ? [node.aliasTypeId] : node.foldedKinds !== undefined && node.kindId !== undefined ? [node.kindId] : []
		)
	);
}

export interface ReadNames {
	kind(id: number): string;
	field(name: string): string;
}

export function readNames(kindEntries: readonly KindEnumEntry[], fieldIds: readonly { readonly name: string }[]): ReadNames {
	const kinds = new Map<number, string>();
	for (const { name, id } of kindConstants(kindEntries)) if (!kinds.has(id)) kinds.set(id, name);
	const fields = new Set(fieldIds.map((field) => field.name));
	return {
		kind(id) {
			const name = kinds.get(id);
			if (name === undefined) throw new Error(`node read facts: kind id ${id} has no constant in kind_ids.rs`);
			return name;
		},
		field(name) {
			if (!fields.has(name)) throw new Error(`node read facts: '${name}' is not in parser.c's field table`);
			return fieldConstName(name);
		}
	};
}

export interface ReadFactsCtx {
	readonly nodeMap: NodeMap;
	readonly kindEntries: readonly KindEnumEntry[];
	readonly names: ReadNames;
	readonly listOwners: ReadonlySet<string>;
	readonly wrappedLists: ReadonlyMap<string, AssembledNode>;
	readonly displayIds: ReadonlySet<number>;
	readonly folds: ReadonlyMap<number, readonly number[]>;
	readonly grammar: string;
}

export const kindArg = (id: number, ctx: ReadFactsCtx): RustArgumentInput => rustArg.path('kind', ctx.names.kind(id));

const kindList = (ids: readonly number[], ctx: ReadFactsCtx): RustArgumentInput => rustArg.list(ids.map((id) => kindArg(id, ctx)));

const oneOrList = (items: readonly RustArgumentInput[]): RustArgumentInput => (items.length === 1 ? items[0]! : rustArg.list(items));

const tokenGroup = (id: number, ctx: ReadFactsCtx): RustArgumentInput =>
	rustArg.either([id, ...foldedTokens(ctx.folds, id, ctx.kindEntries, ctx.nodeMap)].map((each) => kindArg(each, ctx)));

const RENDER_MARKERS: ReadonlySet<string> = new Set([INDENT_TEXT, DEDENT_TEXT]);

export interface LayoutToken {
	readonly id: number;
	readonly parsedId: number;
	readonly text: string | undefined;
}

export function layoutTokenIds(node: AbstractAssembledCompound, ctx: ReadFactsCtx, slots: readonly AssembledNonterminal[]): number[] {
	return [...new Set(layoutTokens(node, ctx, slots).map(({ parsedId }) => parsedId))];
}

export function layoutTokens(node: AbstractAssembledCompound, ctx: ReadFactsCtx, slots: readonly AssembledNonterminal[]): LayoutToken[] {
	const slotFields = new Set(slots.map((slot) => slot.fieldName));
	const slotKinds = new Set(slots.flatMap(slotKindNames));
	const tokens: LayoutToken[] = [];
	const add = (id: number, parsedId: number, text: string | undefined): void => {
		if (!tokens.some((token) => token.id === id && token.parsedId === parsedId && token.text === text)) tokens.push({ id, parsedId, text });
	};
	const externals = new Set((ctx.nodeMap.externals ?? []).flatMap((entry) => (entry.type === SYMBOL ? [entry.name] : [])));
	if (node instanceof AssembledLexedPattern) return tokens;
	for (const token of node.templateTokens) {
		if (token.within.some((field) => slotFields.has(field))) continue;
		if (token.type === STRING) {
			if (RENDER_MARKERS.has(token.value)) continue;
			if (token.resolvedKindId === undefined) throw new Error(`node.rs: '${node.kind}' layout token ${JSON.stringify(token.value)} has no stamped kind id`);
			add(token.resolvedKindId, token.storageKindId ?? token.resolvedKindId, token.value);
			continue;
		}
		const referenced = ctx.nodeMap.nodes.get(token.name);
		const fixedLeaf = referenced !== undefined && isFixedTextLeaf(referenced);
		const fixed = token.field === undefined ? token.literal !== undefined || externals.has(token.name) || (fixedLeaf && !slotKinds.has(token.name)) : fixedLeaf;
		if (!fixed) continue;
		if (token.kindId === undefined) throw new Error(`node.rs: '${node.kind}' layout symbol '${token.name}' has no stamped kind id`);
		const inlined = token.aliasedTo === undefined && fixedLeaf && isParserHiddenKind(referenced.kind, ctx.kindEntries) ? storageNodeOf(referenced).resolvedKindId : undefined;
		add(token.kindId, inlined ?? token.kindId, token.literal ?? fixedTextOfKind(referenced));
	}
	return tokens;
}

export function listItemSlot(node: AssembledNode): AssembledNonterminal | undefined {
	const nodeStorage = storageNodeOf(node);
	if (!(nodeStorage instanceof AssembledList)) return undefined;
	const flagged = flankArgs(nodeStorage) !== undefined || nodeStorage.separatorCandidateKindNames.length > 0;
	return flagged ? canonicalSeparatedListField(nodeStorage) : undefined;
}

function refuseVisibleContent(envelope: string, name: string, content: AssembledNode | undefined): void {
	const contentStorage = content === undefined ? undefined : storageNodeOf(content);
	if (contentStorage instanceof AssembledSupertype || contentStorage instanceof AssembledList) return;
	throw emitShapeFailure({
		code: 'envelope-holds-visible-kind',
		ownerKind: envelope,
		message: `the envelope ${envelope} holds the visible kind ${name}; an envelope wraps a hidden rule, and an alias over a visible kind is that kind's display`,
		details: { envelope, content: name }
	});
}

export function nodeArgs(
	node: AssembledNode,
	ownId: number | undefined,
	ctx: ReadFactsCtx,
	slots: readonly AssembledNonterminal[]
): RustArgumentInput[] {
	if (node.modelType === 'supertypeEnvelope') {
		const contents = envelopeContentKinds(node).map((name) => [name, ctx.nodeMap.nodes.get(name)] as const);
		for (const [name, content] of contents) refuseVisibleContent(node.kind, name, content);
		const listed = envelopeContentIsList(node, ctx.nodeMap);
		refuseMixedListContent(node, ctx.nodeMap);
		return [
			rustArg.named('kind', kindArg(node.aliasTypeId, ctx)),
			rustArg.path('display'),
			rustArg.named('content', rustArg.path('content')),
			...(listed ? [rustArg.path('content_list')] : [])
		];
	}
	if (ownId === undefined)
		throw emitShapeFailure({
			code: 'kind-without-parser-symbol',
			ownerKind: node.kind,
			message: `${node.kind} has no parser symbol, so no reader can claim it: a kind minted only after the parser was generated cannot be read`,
			proposal: `declare ${node.kind} in the grammar so the parser issues it, or stop referring to it from a slot`
		});
	const folded = foldedTokens(ctx.folds, ownId, ctx.kindEntries, ctx.nodeMap);
	const displays = displayIdsOf(node.kindId, { nodeMap: ctx.nodeMap });
	const shown = envelopesOverList(node, ctx.nodeMap);
	const foldedAway = [...ctx.folds.keys()].some((display) => display !== ownId && foldedTokens(ctx.folds, display, ctx.kindEntries, ctx.nodeMap).includes(ownId));
	const args = [
		rustArg.named('kind', kindArg(ownId, ctx)),
		...(foldedAway || folded.length > 0 ? [DECIDED_STAMP] : []),
		...(displays.length === 0 ? [] : [rustArg.named('displays', kindList(displays, ctx))]),
		...(shown.length === 0 ? [] : [rustArg.named('shown_as', kindList(shown.map((envelope) => envelope.aliasTypeId), ctx))])
	];
	if (isTextLeaf(node)) {
		const fixed = kindIdText(node);
		if (fixed !== undefined) return [...args, rustArg.named('text', rustArg.text(fixed))];
		return [...args, rustArg.path('text'), ...(carriageReturnKinds(ctx.nodeMap).has(node.kind) ? [rustArg.path('swallows_cr')] : [])];
	}
	const interior = interiorOf(node);
	if (interior !== undefined) {
		const read = [...args, rustArg.named('interior', rustArg.text(interior.regex))];
		const affixed = affixedInterior(node);
		if (affixed === undefined) return read;
		const scanned = ruleListParts(ctx.nodeMap.externals ?? []).names.includes(node.kind);
		return [...read, rustArg.named('affixes', rustArg.tuple(rustArg.text(affixed.open), rustArg.text(affixed.close))), ...(scanned ? [rustArg.path('scanned')] : [])];
	}
	if (ctx.listOwners.has(node.kind)) args.push(rustArg.named('min_depth', rustArg.number(2)));
	const nodeStorage = storageNodeOf(node);
	const layout = nodeStorage instanceof AbstractAssembledCompound ? layoutTokenIds(nodeStorage, ctx, slots) : [];
	if (layout.length > 0) args.push(rustArg.named('layout', rustArg.list(layout.map((id) => tokenGroup(id, ctx)))));
	const item = listItemSlot(node);
	const wrapper = ctx.wrappedLists.get(node.kind);
	refuseFlatListCycle(node, ctx);
	if (item !== undefined) args.push(rustArg.named('item', rustArg.path(rustFieldIdent(item.storageName))));
	if (wrapper !== undefined) args.push(rustArg.path('wrapped_items'));
	return args;
}

function envelopeContentKinds(envelope: AssembledSupertypeEnvelope): string[] {
	return envelope.slots.flatMap((slot) => slotKindNames(slot));
}

function envelopeConcreteContents(envelope: AssembledSupertypeEnvelope, nodeMap: NodeMap): AssembledNode[] {
	return envelopeContentKinds(envelope).flatMap((name) => concreteKindsOf(name, nodeMap)).flatMap((kind) => nodeMap.nodes.get(kind) ?? []);
}

export function envelopeListOf(envelope: AssembledSupertypeEnvelope, nodeMap: NodeMap): AssembledNode | undefined {
	const contents = envelopeConcreteContents(envelope, nodeMap);
	const lists = contents.filter((content) => storageNodeOf(content) instanceof AssembledList);
	if (new Set(lists.map((list) => list.kind)).size > 1) {
		throw emitShapeFailure({
			code: 'envelope-holds-several-lists',
			ownerKind: envelope.kind,
			message: `the envelope ${envelope.kind} holds the lists ${[...new Set(lists.map((list) => list.kind))].join(', ')}, and its record is one list's under the envelope kind, so nothing in it says which`,
			details: { envelope: envelope.kind, lists: lists.map((list) => list.kind) }
		});
	}
	return lists.length > 0 && lists.length === contents.length ? lists[0] : undefined;
}

function refuseMixedListContent(envelope: AssembledSupertypeEnvelope, nodeMap: NodeMap): void {
	const contents = envelopeConcreteContents(envelope, nodeMap);
	const lists = contents.filter((content) => storageNodeOf(content) instanceof AssembledList);
	if (lists.length === 0 || lists.length === contents.length) return;
	throw emitShapeFailure({
		code: 'envelope-mixes-list-content',
		ownerKind: envelope.kind,
		message: `the envelope ${envelope.kind} holds the list ${lists[0]!.kind} beside ${contents.find((content) => !(storageNodeOf(content) instanceof AssembledList))!.kind}, so a list's charge would apply to one content and not the other`,
		details: { envelope: envelope.kind, lists: lists.map((list) => list.kind) }
	});
}

export function envelopeContentIsList(envelope: AssembledSupertypeEnvelope, nodeMap: NodeMap): boolean {
	return envelopeListOf(envelope, nodeMap) !== undefined;
}

const envelopesOverLists = new WeakMap<NodeMap, ReadonlyMap<string, readonly AssembledSupertypeEnvelope[]>>();

export function envelopesOverList(list: AssembledNode, nodeMap: NodeMap): readonly AssembledSupertypeEnvelope[] {
	let byList = envelopesOverLists.get(nodeMap);
	if (byList === undefined) {
		const built = new Map<string, AssembledSupertypeEnvelope[]>();
		for (const node of nodeMap.nodes.values()) {
			if (node.modelType !== 'supertypeEnvelope') continue;
			const content = envelopeListOf(node, nodeMap);
			if (content === undefined) continue;
			const held = built.get(content.kind) ?? [];
			if (!held.includes(node)) built.set(content.kind, [...held, node]);
		}
		byList = built;
		envelopesOverLists.set(nodeMap, byList);
	}
	return byList.get(list.kind) ?? [];
}

function flatEntriesOf(list: AssembledNode, ctx: ReadFactsCtx): readonly (readonly [AssembledNode, AssembledNonterminal])[] {
	const item = listItemSlot(list);
	const wrapper = ctx.wrappedLists.get(list.kind);
	return [...(item === undefined ? [] : [[list, item] as const]), ...(wrapper === undefined ? [] : storageNodeOf(wrapper).slots.map((slot) => [wrapper, slot] as const))];
}

function refuseFlatListCycle(list: AssembledNode, ctx: ReadFactsCtx): void {
	const visited = new Set<string>([list.kind]);
	const search = (current: AssembledNode, trail: readonly string[]): void => {
		const seen = new Set<string>();
		const reach = (name: string, from: string, envelopes: readonly string[]): void => {
			for (const kind of concreteKindsOf(name, ctx.nodeMap)) {
				if (seen.has(kind)) continue;
				seen.add(kind);
				const held = ctx.nodeMap.nodes.get(kind);
				if (held?.modelType === 'supertypeEnvelope') {
					if (envelopeContentIsList(held, ctx.nodeMap)) continue;
					for (const content of envelopeContentKinds(held)) reach(content, from, [...envelopes, kind]);
				} else if (held !== undefined && listItemSlot(held) !== undefined) {
					const path = [...trail, from, ...envelopes, kind];
					if (held.kind === list.kind) {
						const through = envelopes.length === 0 ? '' : ` through the envelope ${envelopes.join(', then ')}`;
						const route = trail.length === 0 ? '' : ` by way of ${trail.join(' -> ')}`;
						throw emitShapeFailure({
							code: 'flat-list-cycle',
							ownerKind: list.kind,
							message: `the list ${list.kind} reads its items at its own depth, and ${from} can be the list ${kind}${through}${route}, which would read its own items there too, without end (${path.join(' -> ')})`,
							proposal: `break the cycle in the grammar layer: give ${from} a variant or field that keeps ${kind} from standing for ${list.kind}'s item, or make the envelope hold a different node`,
							details: { list: list.kind, path, envelopes }
						});
					}
					if (!visited.has(held.kind)) {
						visited.add(held.kind);
						search(held, path);
					}
				}
			}
		};
		for (const [owner, slot] of flatEntriesOf(current, ctx))
			for (const name of slotKindNames(slot)) reach(name, `${owner.kind}.${slot.propertyName}`, []);
	};
	search(list, []);
}

export function takesUntagged(slot: AssembledNonterminal, ctx: ReadFactsCtx): boolean {
	const routes = queryRoutesOf(slot, ctx.nodeMap);
	return routes.fields.length === 0 || routes.kinds.length > 0;
}

export interface PresenceKeyword {
	readonly id: number;
	readonly envelope: boolean;
	readonly token?: number;
}

export function presenceKeyword(
	shape: Extract<NodeSlotShape, { readonly tag: 'presence' }>,
	owner: AssembledNode,
	slot: AssembledNonterminal,
	ctx: ReadFactsCtx
): PresenceKeyword {
	const value = shape.kind === undefined ? slot.values.find((each) => 'value' in each && each.value === shape.text) : slot.values[0];
	if (value?.parseKindId !== undefined && presenceIsAliased(value, ctx)) {
		const token = literalTokenOf(value, ctx);
		return { id: value.parseKindId, envelope: true, ...(token === undefined ? {} : { token }) };
	}
	if (value !== undefined && shape.kind === undefined && value.parseKindId !== undefined) return { id: value.parseKindId, envelope: false };
	const marker = shape.kind === undefined ? undefined : ctx.nodeMap.nodes.get(shape.kind.kind);
	const markerStorage = storageNodeOf(marker);
	if (marker !== undefined && markerStorage !== undefined && isFixedTextLeaf(markerStorage) && markerStorage.resolvedKindId !== undefined && isParserHiddenKind(marker.kind, ctx.kindEntries)) {
		return { id: markerStorage.resolvedKindId, envelope: false };
	}
	const keyword = shape.kind === undefined ? undefined : findKindEntry(ctx.kindEntries, shape.kind.kind);
	if (keyword === undefined)
		throw emitShapeFailure({
			code: 'presence-keyword-without-parser-symbol',
			ownerKind: owner.kind,
			slotName: slot.name,
			message: `${owner.kind}.${slot.name}'s presence keyword has no parser symbol, so the reader cannot tell whether the slot is present`
		});
	return { id: keyword.id, envelope: false };
}

function literalTokenOf(value: AssembledNonterminal['values'][number], ctx: Pick<ReadFactsCtx, 'kindEntries'>): number | undefined {
	return 'value' in value ? ctx.kindEntries.find((entry) => entry.anon === true && entry.literalText === value.value)?.id : undefined;
}

export function listedTokens(slot: AssembledNonterminal, ctx: Pick<ReadFactsCtx, 'kindEntries'>): number[] {
	const listed = slot.values.flatMap((value) => {
		if (value.parseKindId === undefined || !presenceIsAliased(value, ctx)) return [];
		const shown = ctx.kindEntries.find((entry) => entry.id === value.parseKindId);
		if (shown === undefined || shown.anon === true || isParserHiddenKind(shown.kind, ctx.kindEntries)) return [];
		const token = literalTokenOf(value, ctx);
		return token === undefined ? [] : [token];
	});
	return [...new Set(listed)];
}

function presenceIsAliased(value: AssembledNonterminal['values'][number], ctx: Pick<ReadFactsCtx, 'kindEntries'>): boolean {
	if (isNodeRef(value)) return value.parseKind !== undefined && value.parseKind.name !== ctx.kindEntries.find((entry) => entry.id === value.storageKindId)?.kind;
	const shown = ctx.kindEntries.find((entry) => entry.id === value.parseKindId);
	return shown?.anon !== true || shown.literalText !== value.value;
}

export function slotArgs(slot: AssembledNonterminal, owner: AssembledNode, shape: NodeSlotShape, ctx: ReadFactsCtx): RustArgumentInput[] {
	const args: RustArgumentInput[] = [];
	const routes = queryRoutesOf(slot, ctx.nodeMap);
	if (routes.fields.length > 0) {
		args.push(rustArg.named('field', oneOrList(routes.fields.map((name) => rustArg.path('field', ctx.names.field(name))))));
		if (routes.kinds.length > 0) args.push(rustArg.path('untagged'));
	}
	if (shape.tag === 'presence') {
		const keyword = presenceKeyword(shape, owner, slot, ctx);
		const shown = [keyword.id, ...(keyword.token === undefined ? [] : [keyword.token])];
		args.push(rustArg.named('presence', keyword.envelope ? rustArg.call('display', ...shown.map((id) => kindArg(id, ctx))) : tokenGroup(keyword.id, ctx)));
	}
	const listed = shape.tag === 'presence' ? [] : listedTokens(slot, ctx);
	if (listed.length > 0) args.push(rustArg.named('listed', oneOrList(listed.map((id) => kindArg(id, ctx)))));
	const separators = slotDropKindIds(slot, owner, false);
	const ownerStorage = storageNodeOf(owner);
	if (ownerStorage instanceof AssembledList && slot === listItemSlot(owner)) {
		for (const id of separatorCandidateIds(ownerStorage, ctx)) if (!separators.includes(id)) separators.push(id);
	}
	if (separators.length > 0) args.push(rustArg.named('separator', oneOrList(separators.map((id) => tokenGroup(id, ctx)))));
	if (shape.tag === 'text' && isScalarStorage(slot)) args.push(rustArg.path('scalar'));
	return args;
}

export function captureArgs(slot: AssembledNonterminal, shape: NodeSlotShape): RustArgumentInput[] {
	const spelling = shape.tag === 'presence' && shape.kind === undefined ? [rustArg.named('spelling', rustArg.text(shape.text))] : [];
	return [rustArg.named('capture', rustArg.text(slot.name)), ...spelling];
}

export function flankArgs(list: AssembledList): RustArgumentInput[] | undefined {
	const alone = (other: string | undefined): RustArgumentInput => rustArg.number(other === 'mandatory' ? 1 : 0);
	const args = [
		...(list.leadingDelimiter === 'optional' ? [rustArg.named('leading', alone(list.trailingDelimiter))] : []),
		...(list.trailingDelimiter === 'optional' ? [rustArg.named('trailing', alone(list.leadingDelimiter))] : [])
	];
	return args.length === 0 ? undefined : args;
}

function separatorCandidateIds(list: AssembledList, ctx: ReadFactsCtx): number[] {
	return list.separatorCandidateKindNames.flatMap((name) => {
		const entry = findKindEntry(ctx.kindEntries, name);
		return entry === undefined ? [] : [entry.id];
	});
}

export function separatorKindArgs(list: AssembledList, ctx: ReadFactsCtx): RustArgumentInput[] | undefined {
	if (list.separatorCandidateKindNames.length === 0) return undefined;
	return [rustArg.named('candidates', rustArg.list(separatorCandidateIds(list, ctx).map((id) => tokenGroup(id, ctx))))];
}

export function enumKindArgs(ownId: number, ctx: ReadFactsCtx): RustArgumentInput[] {
	return [rustArg.named('kind', kindArg(ownId, ctx)), rustArg.path('spelled')];
}

export function variantKindArgs(ids: readonly number[], display: boolean, ctx: ReadFactsCtx): RustArgumentInput[] {
	const shown = display ? [] : ids.filter((id) => ctx.displayIds.has(id));
	const plain = ids.filter((id) => !shown.includes(id));
	return [
		...plain.map((id) => kindArg(id, ctx)),
		...shown.map((id) => rustArg.call('display', kindArg(id, ctx))),
		...(display ? [rustArg.path('display')] : [])
	];
}

export function assertOneUntaggedSlot(
	kind: string,
	slots: readonly { readonly name: string; readonly ids: readonly number[] }[],
	kindEntries: readonly KindEnumEntry[]
): void {
	const failures: EmitShapeFailure[] = [];
	for (let i = 0; i < slots.length; i++) {
		for (let j = i + 1; j < slots.length; j++) {
			const shared = slots[i]!.ids.find((id) => slots[j]!.ids.includes(id));
			if (shared === undefined) continue;
			const name = kindEntries.find((entry) => entry.id === shared)?.kind ?? '?';
			const [a, b] = [slots[i]!.name, slots[j]!.name];
			failures.push({
				code: 'untagged-slot-ambiguous',
				ownerKind: kind,
				slotName: a,
				message: `${kind} has two slots, '${a}' and '${b}', that take an untagged ${name} (kind ${shared}); the reader could not choose between them`,
				proposal: `tag one of them with a field in the grammar layer: edits: { ${kind}: { <position>: field('<name>') } } on the arm that fills '${a}' or '${b}'`,
				details: { slots: [a, b], sharedKind: name, sharedKindId: shared }
			});
		}
	}
	if (failures.length > 0) throw emitShapeFailures(failures);
}
