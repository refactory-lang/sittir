import type { PortableBuildArm, PortableFact, PortableSeat, PortableSlotRoute, QueryPlan, QuerySlotEntry, QuerySubject, StepAnchor } from '@sittir/types';
import type { PortableStep } from '@sittir/types';

export interface ProjectionEntry {
	readonly path: string;
	readonly test: readonly { readonly via: readonly PortableStep[]; readonly plan: QueryPlan<QuerySubject> }[];
	readonly refinedBy: readonly number[];
	readonly kindId: boolean;
}

export interface ProjectionArm {
	readonly path: string;
	readonly kind: number;
	readonly arm: PortableBuildArm;
	readonly readable: readonly string[];
	readonly flags: Readonly<Record<string, QueryPlan<QuerySubject>>>;
	readonly facts: readonly PortableFact[];
	readonly textBuilt: boolean;
	readonly tested: { readonly base: readonly string[]; readonly byFlag: Readonly<Record<string, readonly string[]>>; readonly others: readonly string[] };
}

export interface ProjectionUnwrap {
	readonly admits: readonly PortableSeat[];
	readonly pending: readonly { readonly seat: PortableSeat; readonly containers: readonly { readonly key: string; readonly sets?: { readonly kind: number; readonly flags: readonly string[]; readonly elements?: readonly number[] } }[] }[];
	readonly keys: readonly (readonly [string, ProjectionUnwrap, readonly { readonly kind: number; readonly flags: readonly string[]; readonly elements?: readonly number[] }[]])[];
}

export interface ProjectionContainer {
	readonly kind: number;
	readonly key: string;
	readonly kinds: readonly number[];
	readonly held: readonly PortableSlotRoute[];
	readonly seats: readonly PortableSeat[];
	readonly unwrap: ProjectionUnwrap;
	readonly tokens: Readonly<Record<number, string>>;
}

export interface ProjectionEmitInput {
	readonly arms: readonly ProjectionArm[];
	readonly containers: readonly ProjectionContainer[];
	readonly grammar: string;
	readonly root: number;
	readonly kindNames: Readonly<Record<number, string>>;
	readonly imports: { readonly values: string; readonly natives: string };
	readonly hoisted: Readonly<Record<number, readonly string[]>>;
	readonly single: Readonly<Record<number, readonly string[]>>;
	readonly querySlots: Readonly<Record<number, readonly QuerySlotEntry[]>>;
	readonly fixedText: Readonly<Record<number, string>>;
	readonly tokens: Readonly<Record<number, readonly string[]>>;
	readonly readOnly: Readonly<Record<number, readonly { readonly facet: string; readonly slots: readonly string[]; readonly spellings?: Readonly<Record<string, string>> }[]>>;
	readonly meaning: Readonly<Record<number, readonly string[]>>;
	readonly folds: Readonly<Record<number, readonly number[]>>;
	readonly contentTokens: Readonly<Record<number, { readonly facet: string; readonly reads: number }>>;
	readonly entries: Readonly<Record<number, readonly ProjectionEntry[]>>;
}

declare module '@sittir/types' {
	interface PortableSeat {
		readonly part?: string;
	}
	interface PortableSlotStep {
		readonly anchor?: StepAnchor;
	}
	interface PortableSlotRoute {
		readonly anchored?: string;
		readonly split?: string;
	}
}
