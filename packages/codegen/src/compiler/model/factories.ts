import { armsDiffer } from '@sittir/model/arms';
import type { AssembledAlias, AuthoredCompound } from './node-map.ts';
import type { NodeMap } from '../types.ts';
import { storageNodeOf, isAuthoredCompound } from './node-map.ts';
import { hasCatalogEntry, type KindEnumEntry } from './kind-discriminant.ts';
import { type AssembledNode, type AssembledNonterminal, AbstractAssembledCompound } from './node-map.ts';
import { factoryTakesSpreadChildren, soleSlotFacts, soleSlotOf, type SoleSlotFacts } from './shared.ts';
import { registeredSlots } from './shared.ts';
import { classifyFactoryShape, configFactoryShape, forwardedTargetKind, resolveDirectFactorySlot, type ConfigFactoryShape } from './shared.ts';
import { heldSlotOf } from './wrapper-chain.ts';
import { emitShapeFailure } from '../diagnostics/emit-diagnostics.ts';

export type FieldCarryingNode = AuthoredCompound;

interface CoOptionalBranch {
	readonly keys: readonly string[];
	readonly needed: readonly string[];
	readonly options: readonly string[];
	readonly required: readonly string[];
	readonly storageKeys: readonly string[];
}

export function coOptionalBranchOf(node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>, slots: readonly AssembledNonterminal[]): CoOptionalBranch | undefined {
	const stamped = slots.filter((slot) => slot.coOptional !== undefined);
	if (stamped.length === 0) return undefined;
	const branches = new Set(stamped.map((slot) => slot.coOptional?.branch));
	if (branches.size > 1 || branches.has(undefined)) {
		throw new Error(`[factories] kind '${node.kind}': its co-optional slots do not share one optional branch (${[...branches].join(', ')})`);
	}
	const registered = new Set(registeredSlots(storageNodeOf(node)));
	const named = (pick: (slot: AssembledNonterminal) => boolean): string[] => stamped.filter(pick).map((slot) => slot.propertyName);
	const keys = named((slot) => !registered.has(slot));
	const needed = named((slot) => !registered.has(slot) && slot.coOptional?.required === true);
	if (needed.length === 0) {
		throw new Error(`[factories] kind '${node.kind}': its optional branch has no required config slot to tell it present from absent`);
	}
	return { keys, needed, options: named((slot) => registered.has(slot)), required: named((slot) => slot.coOptional?.required === true), storageKeys: stamped.map((slot) => slot.storageKey) };
}

export function coOptionalBranchOfNode(node: AssembledNode): CoOptionalBranch | undefined {
	return isAuthoredCompound(node) ? coOptionalBranchOf(node, storageNodeOf(node).slots) : undefined;
}

export interface ExclusiveArms {
	readonly keys: readonly string[];
	readonly arms: readonly { readonly keys: readonly string[]; readonly needed: readonly string[] }[];
}

export function exclusiveArmsOf(node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>, slots: readonly AssembledNonterminal[]): ExclusiveArms | undefined {
	const stamped = slots.filter((slot) => slot.arms !== undefined);
	if (stamped.length === 0) return undefined;
	const choices = new Set(stamped.map((slot) => slot.arms?.choice));
	if (choices.size > 1) {
		throw new Error(`[factories] kind '${node.kind}': its arm slots do not share one choice (${[...choices].join(', ')})`);
	}
	const registered = new Set(registeredSlots(storageNodeOf(node)));
	if (stamped.some((slot) => registered.has(slot))) {
		throw new Error(`[factories] kind '${node.kind}': an option slot held by only some arms of a choice is not typed`);
	}
	const { armCount } = stamped[0]!.arms!;
	const armIndexes = [...Array(armCount).keys()];
	const shape = (index: number): { keys: string[]; needed: string[] } => ({
		keys: stamped.filter((slot) => slot.arms!.held.some((held) => held.arm === index)).map((slot) => slot.propertyName),
		needed: stamped.filter((slot) => slot.arms!.held.some((held) => held.arm === index && held.required)).map((slot) => slot.propertyName)
	});
	const arms = armIndexes.map(shape).filter((arm, at, all) => all.findIndex((other) => other.keys.join() === arm.keys.join() && other.needed.join() === arm.needed.join()) === at);
	const flags = new Set(stamped.filter((slot) => slot.storageInfo?.kind === 'boolean').map((slot) => slot.propertyName));
	if (!armsDiffer(arms.map((arm) => [arm.keys.filter((key) => !flags.has(key)), arm.needed] as const))) return undefined;
	return { keys: stamped.map((slot) => slot.propertyName), arms };
}

export function exclusiveArmsOfNode(node: AssembledNode): ExclusiveArms | undefined {
	return isAuthoredCompound(node) ? exclusiveArmsOf(node, storageNodeOf(node).slots) : undefined;
}

export function factoryArgumentsOf(node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>, nodeMap: NodeMap): { readonly spreadFacts: SoleSlotFacts | null; readonly singleField: AssembledNonterminal | undefined } {
	const spreadFacts = isAuthoredCompound(node) && factoryTakesSpreadChildren(node, nodeMap) ? soleSlotFacts(node, nodeMap) : null;
	return { spreadFacts, singleField: !spreadFacts ? resolveDirectFactorySlot(node, nodeMap) : undefined };
}

function takesDirectParam(node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>, nodeMap: NodeMap): boolean {
	const { spreadFacts, singleField } = factoryArgumentsOf(node, nodeMap);
	return spreadFacts ? !spreadFacts.multiple : singleField !== undefined;
}

export function forwardedConstructorTarget(
	node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): string | null {
	if (!takesDirectParam(node, nodeMap)) return null;
	return forwardedChildTarget(node, nodeMap, kindEntries);
}

export function forwardedChildTarget(
	node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[],
	slot: AssembledNonterminal | undefined = soleSlotOf(node)
): string | null {
	const target = forwardedTargetKind(node, nodeMap, slot);
	if (target === null) return null;
	if (!hasCatalogEntry(kindEntries, target)) return null;
	const constructorTarget = nodeMap.nodes.get(constructorTargetKind(target, nodeMap));
	if (constructorTarget !== undefined && storageNodeOf(constructorTarget).modelType === 'pattern') return null;
	const targetNode = nodeMap.nodes.get(target);
	const seatedGroup =
		targetNode !== undefined &&
		storageNodeOf(targetNode) instanceof AbstractAssembledCompound &&
		targetNode.seated &&
		classifyFactoryShape(targetNode, nodeMap) === 'config';
	return seatedGroup ? null : target;
}

export type FormArguments =
	| { readonly shape: 'config' }
	| { readonly shape: 'spread' | 'direct'; readonly slot: AssembledNonterminal }
	| { readonly shape: 'forwarded'; readonly slot: AssembledNonterminal; readonly target: AssembledNode };

export function formArgumentsOf(node: AssembledNode, residual: readonly AssembledNonterminal[], nodeMap: NodeMap, kindEntries: readonly KindEnumEntry[]): FormArguments {
	const shape: ConfigFactoryShape = isAuthoredCompound(node) ? configFactoryShape(node, residual, nodeMap) : 'config';
	const [slot] = residual;
	if (shape === 'config' || slot === undefined || !isAuthoredCompound(node)) return { shape: 'config' };
	const takesOptions = registeredSlots(storageNodeOf(node)).length > 0;
	if (shape === 'spread') {
		if (!takesOptions) return { shape, slot };
		throw emitShapeFailure({
			code: 'form-items-beside-options',
			ownerKind: node.kind,
			slotName: slot.name,
			message: `'${node.kind}' has a form that leaves only the list '${slot.name}', and takes options too; no typed form covers items beside options`
		});
	}
	const targetKind = shape === 'forwarded' && !takesOptions ? forwardedChildTarget(node, nodeMap, kindEntries, slot) : null;
	const target = targetKind === null ? undefined : nodeMap.nodes.get(targetKind)!;
	const storage = storageNodeOf(target);
	const sharesKey = storage instanceof AbstractAssembledCompound && storage.configSlots.some((held) => held.propertyName === slot.propertyName);
	return target === undefined || sharesKey ? { shape: 'direct', slot } : { shape: 'forwarded', slot, target };
}

export function restForwardTarget(
	node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): string | null {
	const target = forwardedConstructorTarget(node, nodeMap, kindEntries);
	if (target === null) return null;
	const end = nodeMap.nodes.get(constructorTargetKind(target, nodeMap));
	const shape = end === undefined ? null : classifyFactoryShape(end, nodeMap);
	return shape === 'elements' || shape === 'spread' ? target : null;
}

export function listSpreadTarget(
	node: FieldCarryingNode | AssembledAlias<FieldCarryingNode>,
	nodeMap: NodeMap,
	kindEntries: readonly KindEnumEntry[]
): string | null {
	return registeredSlots(storageNodeOf(node)).length > 0 ? null : restForwardTarget(node, nodeMap, kindEntries);
}

export function forwardedDirectKind(node: AssembledNode, nodeMap: NodeMap): string | null {
	return isAuthoredCompound(node) && takesDirectParam(node, nodeMap) ? forwardedTargetKind(node, nodeMap) : null;
}

export function constructorHolderOf(holder: AssembledNonterminal, kind: AssembledNode, nodeMap: NodeMap): { readonly holder: AssembledNonterminal; readonly kind: AssembledNode } {
	const target = forwardedDirectKind(kind, nodeMap);
	return target === null ? { holder, kind } : constructorHolderOf(heldSlotOf(holder, soleSlotFacts(kind, nodeMap)!.slot, nodeMap), nodeMap.nodes.get(target)!, nodeMap);
}

export function constructorTargetKind(kind: string, nodeMap: NodeMap): string {
	const node = nodeMap.nodes.get(kind);
	const target = node === undefined ? null : forwardedDirectKind(node, nodeMap);
	return target === null ? kind : constructorTargetKind(target, nodeMap);
}
