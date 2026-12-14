import type { QueryPlan, QuerySlotEntry, QuerySubject } from '@sittir/types';
import type { PortableStep } from '@sittir/types';

export interface ProjectionEntry {
	readonly path: string;
	readonly test: readonly { readonly via: readonly PortableStep[]; readonly plan: QueryPlan<QuerySubject> }[];
	readonly refinedBy: readonly number[];
}

export interface ProjectionEmitInput {
	readonly grammar: string;
	readonly imports: { readonly values: string };
	readonly querySlots: Readonly<Record<number, readonly QuerySlotEntry[]>>;
	readonly fixedText: Readonly<Record<number, string>>;
	readonly entries: Readonly<Record<number, readonly ProjectionEntry[]>>;
}
