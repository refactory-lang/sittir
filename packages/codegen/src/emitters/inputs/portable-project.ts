import type { PortableBuildArm, PortableFact, PortableSlotRoute, QueryPlan, QuerySlotEntry, QuerySubject } from '@sittir/types';
import type { PortableStep } from '@sittir/types';

export interface ProjectionEntry {
	readonly path: string;
	readonly test: readonly { readonly via: readonly PortableStep[]; readonly plan: QueryPlan<QuerySubject> }[];
	readonly refinedBy: readonly number[];
}

export interface ProjectionArm {
	readonly path: string;
	readonly kind: number;
	readonly arm: PortableBuildArm;
	readonly readable: readonly string[];
	readonly flags: Readonly<Record<string, QueryPlan<QuerySubject>>>;
	readonly facts: readonly PortableFact[];
	readonly held: readonly PortableSlotRoute[];
}

export interface ProjectionEmitInput {
	readonly arms: readonly ProjectionArm[];
	readonly grammar: string;
	readonly imports: { readonly values: string; readonly natives: string };
	readonly hoisted: Readonly<Record<number, readonly string[]>>;
	readonly single: Readonly<Record<number, readonly string[]>>;
	readonly querySlots: Readonly<Record<number, readonly QuerySlotEntry[]>>;
	readonly fixedText: Readonly<Record<number, string>>;
	readonly entries: Readonly<Record<number, readonly ProjectionEntry[]>>;
}
