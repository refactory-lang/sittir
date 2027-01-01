import { STRING } from '@sittir/model/rule-types'; // @rule-type-consts
import { emitShapeFailure } from '../diagnostics/emit-diagnostics.ts';
import type { NodeMap } from '../types.ts';
import { AbstractAssembledCompound, isRequired, storageNodeOf, type AssembledNode, type AssembledNonterminal } from './node-map.ts';
import { slotKindNames } from './slot-kinds.ts';
import { slotLiteralValues } from './shared.ts';

const QUALIFIED = 'identifier.qualified';
const SIMPLE = 'identifier.simple';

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
	const name = slotAt('name');
	const qualifier = slotAt('qualifier');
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
