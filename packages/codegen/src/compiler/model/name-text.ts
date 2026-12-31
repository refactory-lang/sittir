import { STRING } from '@sittir/model/rule-types'; // @rule-type-consts
import { emitShapeFailure } from '../diagnostics/emit-diagnostics.ts';
import type { NodeMap } from '../types.ts';
import { AbstractAssembledCompound, AssembledPattern, isRequired, storageNodeOf, surfaceNodeOf, type AssembledNode, type AssembledNonterminal } from './node-map.ts';
import { slotKindNames } from './slot-kinds.ts';
import { slotLiteralValues } from './shared.ts';

export const QUALIFIED = 'identifier.qualified';
export const SIMPLE = 'identifier.simple';
export const QUALIFIED_SLOTS = { qualifier: 'qualifier', name: 'name' } as const;

export interface NameText {
	readonly name: AssembledNonterminal;
	readonly qualifier: AssembledNonterminal;
	readonly mark: string;
	readonly markSlot?: AssembledNonterminal;
	readonly alone: 'refused' | 'the name' | 'behind the mark';
}

const isQualified = (path: string): boolean => path === QUALIFIED || path.startsWith(`${QUALIFIED}.`);

function unwritten(node: AssembledNode, why: string): never {
	throw emitShapeFailure({
		code: 'qualified-name-unwritten',
		ownerKind: node.kind,
		message: `'${node.kind}' claims ${QUALIFIED}, so its builder takes a whole name as one text, but ${why}`,
		proposal: `claim the kind's slots as @qualifier and @name and, where it has several marks, the one a name takes`
	});
}

export function nameTextOf(node: AssembledNode, nodeMap: NodeMap): NameText | undefined {
	const claim = node.claims.find(({ path }) => isQualified(path));
	const storage = storageNodeOf(node);
	if (claim === undefined) return undefined;
	if (!(storage instanceof AbstractAssembledCompound)) return unwritten(node, 'it has no slots');
	const slotAt = (member: string): AssembledNonterminal =>
		storage.slots.find((slot) => slot.name === (claim.slots?.[member] ?? member)) ?? unwritten(node, `no slot of it is its ${member}`);
	const name = slotAt(QUALIFIED_SLOTS.name);
	const qualifier = slotAt(QUALIFIED_SLOTS.qualifier);
	const marks = storage.templateTokens.flatMap((token) =>
		token.type === STRING && (claim.tokens === undefined || claim.tokens.includes(token.value)) && token.within.every((field) => field === qualifier.name) ? [{ text: token.value, optional: token.optional === true }] : []
	);
	const [mark, ...others] = marks;
	if (mark === undefined || others.length > 0) return unwritten(node, `${marks.length === 0 ? 'no mark stands' : `${marks.map(({ text }) => `'${text}'`).join(' and ')} stand`} between its parts`);
	const markSlot = storage.configSlots.find((slot) => slot !== name && slot !== qualifier && slotLiteralValues(slot).includes(mark.text));
	const more = storage.configSlots.find((slot) => slot !== name && slot !== qualifier && slot !== markSlot && isRequired(slot));
	if (more !== undefined) return unwritten(node, `its ${more.name} has no place in a name`);
	const alone = isRequired(qualifier) ? 'refused' : mark.optional ? 'the name' : 'behind the mark';
	const holdsPlainName = (slot: AssembledNonterminal): boolean =>
		slotKindNames(slot).some((kind) => (alone === 'the name' && nodeMap.nodes.get(kind) === node) || nodeMap.nodes.get(kind)?.claims.some(({ path }) => path === SIMPLE) === true);
	if (!holdsPlainName(name) || !holdsPlainName(qualifier)) return undefined;
	return { name, qualifier, mark: mark.text, ...(markSlot === undefined ? {} : { markSlot }), alone };
}

export function namesHeldLeft({ qualifier }: NameText, node: AssembledNode, nodeMap: NodeMap): readonly { readonly node: AssembledNode; readonly mark: string }[] {
	const held = slotKindNames(qualifier).flatMap((kind) => {
		const other = nodeMap.nodes.get(kind);
		const text = other === undefined ? undefined : nameTextOf(other, nodeMap);
		return other === undefined || text === undefined ? [] : [{ node: other, mark: text.mark }];
	});
	const ordered = [...held.filter((other) => other.node === node), ...held.filter((other) => other.node !== node)];
	const repeated = ordered.find(({ mark }, i) => ordered.findIndex((other) => other.mark === mark) !== i);
	if (repeated !== undefined) return unwritten(node, `'${repeated.mark}' in its ${qualifier.name} is the mark of more than one kind`);
	return ordered;
}

export interface NameParts extends NameText {
	readonly node: AssembledNode;
	readonly plain: readonly AssembledNode[];
	readonly most?: number;
}

const defaultNames = new WeakMap<NodeMap, { readonly node: AssembledNode | undefined }>();

function defaultNameOf(nodeMap: NodeMap): AssembledNode | undefined {
	const known = defaultNames.get(nodeMap) ?? { node: surfaceNodeOf([...nodeMap.nodes.values()].find((node) => node.claims.some((claim) => claim.path === QUALIFIED && claim.default === true))) };
	defaultNames.set(nodeMap, known);
	return known.node;
}

export function plainNameTakenBy(node: AssembledNode, nodeMap: NodeMap): AssembledNode | undefined {
	const from = defaultNameOf(nodeMap);
	const takes = from !== undefined && from !== surfaceNodeOf(node) && node.claims.some(({ path }) => path === QUALIFIED) && nameTextOf(node, nodeMap) !== undefined;
	return takes ? from : undefined;
}

export function nameChangeAt(kinds: readonly string[], nodeMap: NodeMap): { readonly from: AssembledNode; readonly to: AssembledNode } | undefined {
	const held = [...new Set(kinds.flatMap((kind) => surfaceNodeOf(nodeMap.nodes.get(kind)) ?? []))];
	const from = defaultNameOf(nodeMap);
	if (from === undefined || held.includes(from)) return undefined;
	const [to, ...others] = held.filter((node) => plainNameTakenBy(node, nodeMap) !== undefined);
	return to === undefined || others.length > 0 ? undefined : { from, to };
}

export function namePartsAt({ kind }: Pick<AssembledNode, 'kind'>, nodeMap: NodeMap): NameParts | undefined {
	const node = nodeMap.nodes.get(kind);
	const claims = (other: AssembledNode, path: string): boolean => other.claims.some((claim) => claim.path === path);
	if (node === undefined || !(storageNodeOf(node) instanceof AssembledPattern) || !claims(node, SIMPLE)) return undefined;
	const qualified = defaultNameOf(nodeMap);
	const text = qualified === undefined ? undefined : nameTextOf(qualified, nodeMap);
	if (qualified === undefined || text === undefined || !slotKindNames(text.name).includes(node.kind)) return undefined;
	const plain = [...new Set([text.qualifier, text.name].flatMap(slotKindNames))].flatMap((kind) => nodeMap.nodes.get(kind) ?? []).filter((other) => claims(other, SIMPLE));
	return { ...text, node: qualified, plain, ...(slotKindNames(text.qualifier).includes(qualified.kind) ? {} : { most: 2 }) };
}
