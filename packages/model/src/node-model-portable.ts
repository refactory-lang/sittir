import type { PortableMountCall } from './portable-table.ts';
import type { PortableCondition } from './portable-read-table.ts';
import type { StepAnchor } from '@semmetree/types/query-plan';
import type { Delimiter } from './delimiter.ts';
import type { NodeModelSlot } from './node-model.ts';

export interface Adjacent {
	readonly previous?: SlotSelector;
	readonly next?: SlotSelector;
}

export interface SlotSelector {
	readonly field: string | null;
	readonly kind: string | null;
	readonly after: SlotSelector | null;
	readonly anchor: StepAnchor | null;
	readonly adjacent?: Adjacent;
}

export type ModelSlot = Pick<NodeModelSlot, 'name' | 'propertyName' | 'required' | 'multiple' | 'minimum' | 'chain'> & {
	readonly storage: string;
	readonly kinds: readonly string[];
	readonly terminals: readonly string[];
	readonly contextualKeywords?: Readonly<Record<string, readonly string[]>>;
	readonly fixedTokens?: true;
	readonly registered?: true;
	readonly valueSource?: true;
	readonly mounts?: Readonly<Record<string, ModelMount>>;
	readonly flattens?: readonly string[];
	readonly tuples?: readonly string[];
};

export interface ModelMount {
	readonly mount: string;
	readonly call: PortableMountCall;
	readonly nested?: Readonly<Record<string, PortableMountCall>>;
}

export interface SlotStep {
	readonly owner: string;
	readonly slot: string;
	readonly anchor?: StepAnchor;
}

export interface Pin {
	readonly name: string;
	readonly slot: string;
	readonly text: string;
}

export interface NamespaceLevel {
	readonly depth: number;
	readonly paths: number;
	readonly kinds: number;
	readonly refinements: number;
}

export interface ContainerUnwrap {
	readonly slot: string;
	readonly kinds: readonly string[];
	readonly terminals: readonly string[];
	readonly list: boolean;
	readonly slots?: readonly ContainerDataSlot[];
	readonly modifiers?: readonly string[];
	readonly modified?: readonly string[];
	readonly refined?: true;
	readonly named?: true;
}

export interface ContainerDataSlot {
	readonly name: string;
	readonly slot: ModelSlot;
	readonly list?: boolean;
}

export interface PortableRead {
	readonly vocab: string;
	readonly toplevel: boolean;
	readonly within: readonly string[];
	readonly pins: readonly Pin[];
	readonly test: readonly PortableCondition[];
	readonly template?: { readonly target: string; readonly template: string; readonly holes: readonly string[] };
}

export interface PortableCovered {
	readonly path: string;
	readonly cases: number;
	readonly refinements: readonly string[];
	readonly overlapping?: readonly string[];
}

export type PortableSlotRoute = (
	| { readonly name: string; readonly route: 'slot'; readonly slot: string; readonly except?: readonly string[]; readonly path: readonly SlotStep[] }
	| { readonly name: string; readonly route: 'kind'; readonly kind: string; readonly path: readonly SlotStep[] | null }
	| { readonly name: string; readonly route: 'presence'; readonly via: readonly SlotSelector[]; readonly token: string; readonly path: readonly SlotStep[] | null }
	| {
			readonly name: string;
			readonly route: 'nested';
			readonly via: readonly SlotSelector[];
			readonly parent: string;
			readonly slot: string | null;
			readonly multiple: boolean;
			readonly path: readonly SlotStep[] | null;
	  }
	| { readonly name: string; readonly route: 'delimiter'; readonly delimiter: Delimiter; readonly items?: SlotStep; readonly singleElementNoTrailingKinds?: readonly string[]; readonly path: readonly SlotStep[] | null }
) & { readonly modifier?: true; readonly spelled?: true };

export interface PortableKind {
	readonly vocab?: string;
	readonly read?: readonly PortableRead[];
	readonly covered?: readonly PortableCovered[];
	readonly slots?: readonly PortableSlotRoute[];
	readonly container?: ContainerUnwrap;
}

export interface PortableNodeModel {
	readonly grammar: string;
	readonly kinds: Readonly<Record<string, PortableKind>>;
	readonly namespaces: { readonly levels: readonly NamespaceLevel[] };
}
