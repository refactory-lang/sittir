import type { KeptValues } from '@semmetree/model/kind-modifiers';
import type { QueryPlan } from '@semmetree/types/query-plan';
import type { PortableReadInput } from './portable-project.ts';

export interface GuardedKind {
	readonly kind: number;
	readonly byId: boolean;
	readonly holds: readonly string[];
	readonly fails: readonly (string | null)[];
}

export interface GuardedPath {
	readonly path: string;
	readonly namespace: boolean;
	readonly kinds: readonly number[];
	readonly tested: readonly GuardedKind[];
	readonly test?: string;
	readonly texts?: readonly string[];
}

export interface ListedModifier {
	readonly name: string;
	readonly tests: readonly { readonly kind: number; readonly plan: QueryPlan }[];
}

export interface SteppedGuard {
	readonly path: string;
	readonly values: KeptValues;
	readonly listed: readonly string[];
}

export interface PortableIsEmitInput extends PortableReadInput {
	readonly imports: { readonly values: string; readonly paths: string };
	readonly paths: readonly GuardedPath[];
	readonly texts: readonly (readonly [text: string, kinds: readonly number[]])[];
	readonly stepped: readonly SteppedGuard[];
	readonly listed: readonly ListedModifier[];
}
