import type { PortableBuildArm, PortableSeat, PortableSlotRoute } from '@sittir/model/portable-table';
import type { PortableFact, PortableStep, QueryPlan, QuerySlotEntry, QuerySubject } from '@sittir/types/query-plan';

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
	readonly pick?: { readonly slot: string; readonly texts: readonly string[] };
	readonly readable: readonly string[];
	readonly modifiers: Readonly<Record<string, QueryPlan<QuerySubject>>>;
	readonly facts: readonly PortableFact[];
	readonly textBuilt: boolean;
	readonly heldSlots: readonly string[];
	readonly tested: { readonly base: readonly string[]; readonly byModifier: Readonly<Record<string, readonly string[]>>; readonly others: readonly string[] };
}

export interface ProjectionUnwrap {
	readonly admits: readonly PortableSeat[];
	readonly pending: readonly { readonly seat: PortableSeat; readonly containers: readonly { readonly key: string; readonly sets?: { readonly kind: number; readonly modifiers: readonly string[]; readonly elements?: readonly number[] } }[] }[];
	readonly keys: readonly (readonly [string, ProjectionUnwrap, readonly { readonly kind: number; readonly modifiers: readonly string[]; readonly elements?: readonly number[] }[]])[];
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
	readonly retain?: readonly string[];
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
