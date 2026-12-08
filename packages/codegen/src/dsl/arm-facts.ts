import { isNodeRef, type ArmSource, type AssembledSupertype, type NodeBackedRef } from '../compiler/model/node-map.ts';
import type { LabelProvenance } from '../types/rule.ts';
import { armNameOf } from './arm-names.ts';
import { readBag } from './annotations.ts';

export interface ArmFacts {
	readonly variant?: string;
	readonly variantOf?: string;
	readonly definedBy?: LabelProvenance;
	readonly default?: true;
	readonly flattened?: true;
}

const NONE: ArmFacts = {};
const FACTS = new WeakMap<ArmSource, ArmFacts>();

function factsOfArm(arm: ArmSource): ArmFacts {
	const bag = readBag(arm.annotations);
	if (bag === undefined) return NONE;
	const variantOf = bag.variantOf === undefined ? undefined : (arm.ownerRenames?.get(bag.variantOf) ?? bag.variantOf);
	const literalName = variantOf === undefined || arm.literalDisplay === undefined ? undefined : armNameOf(variantOf, arm.literalDisplay, arm.supertypes.has(variantOf));
	const variant = bag.variant ?? literalName;
	return {
		...(variant === undefined ? {} : { variant, variantOf }),
		...(variant === undefined ? {} : { definedBy: bag.definedBy ?? ('override' as const) }),
		...(bag.default === true ? { default: true as const } : {}),
		...(bag.flattened === true ? { flattened: true as const } : {})
	};
}

export function armFactsOf(ref: { readonly arm?: ArmSource }): ArmFacts {
	if (ref.arm === undefined) return NONE;
	const known = FACTS.get(ref.arm);
	if (known !== undefined) return known;
	const facts = factsOfArm(ref.arm);
	FACTS.set(ref.arm, facts);
	return facts;
}

export function variantSubtypesOf(node: AssembledSupertype): readonly NodeBackedRef[] | undefined {
	const refs = node.subtypes.filter(isNodeRef);
	return refs.length >= 2 && refs.every((ref) => armFactsOf(ref).variantOf === node.variantOwner && armFactsOf(ref).variant !== undefined) ? refs : undefined;
}

export function defaultVariantSubtypeOf(node: AssembledSupertype): NodeBackedRef | undefined {
	return variantSubtypesOf(node)?.find((ref) => armFactsOf(ref).default === true);
}

export function optionDefaultSubtypeOf(node: AssembledSupertype): NodeBackedRef | undefined {
	return node.optionDefaultArm === undefined ? undefined : variantSubtypesOf(node)?.find((ref) => armFactsOf(ref).variant === node.optionDefaultArm);
}
