import type { SlotModifierRefusal, SlotModifierTest } from '@semmetree/types';
import type { PortableFact, PortableStep, QueryPlan, QuerySubject } from '@semmetree/types/query-plan';

export interface PortableCondition {
	readonly up: number;
	readonly via: readonly PortableStep[];
	readonly plan: QueryPlan<QuerySubject>;
}

export interface PortableReadEntry {
	readonly path: string;
	readonly within: readonly (number | null)[];
	readonly test: readonly PortableCondition[];
	readonly refines?: readonly string[];
}

export interface PortablePath {
	readonly ids: readonly number[];
	readonly structurePaths: { readonly under: readonly string[]; readonly also: readonly string[] };
	readonly namespace?: true;
	readonly targets?: readonly string[];
}

export type ModifierPlans = Readonly<Record<string, QueryPlan | null>>;

export type SlotModifierTests = Readonly<Record<string, Readonly<Record<string, SlotModifierTest | SlotModifierRefusal>>>>;

export interface PortableReadTable {
	readonly paths: Readonly<Record<string, PortablePath>>;
	readonly entries: Readonly<Record<number, readonly PortableReadEntry[]>>;
	readonly facts: Readonly<Record<number, readonly PortableFact[]>>;
	readonly fixedText: Readonly<Record<number, string>>;
	readonly literals: readonly number[];
	readonly modifiers: Readonly<Record<number, ModifierPlans>>;
	readonly pathValues: Readonly<Record<number, ModifierPlans>>;
	readonly slotModifiers: Readonly<Record<number, SlotModifierTests>>;
}
