import type { PortableBuildArm, PortableBuildTable, PortableSeat, PortableSlotRoute } from '@semmetree/model/portable-table';
import type { SlotClaim } from '@semmetree/model/portable-unread';
import type { PortableFact, QueryPlan, QuerySlotEntry, QuerySubject } from '@semmetree/types/query-plan';
import type { PortableCommentText } from '@semmetree/model/portable-table';

export interface ProjectionArm {
	readonly path: string;
	readonly kind: number;
	readonly arm: PortableBuildArm;
	readonly pick?: { readonly slot: string; readonly texts: readonly string[] };
	readonly readable: readonly string[];
	readonly modifiers: Readonly<Record<string, QueryPlan<QuerySubject>>>;
	readonly facts: readonly PortableFact[];
	readonly textBuilt: boolean;
	readonly commentText?: PortableCommentText;
	readonly heldSlots: readonly string[];
	readonly tested: { readonly base: readonly string[]; readonly byModifier: Readonly<Record<string, readonly string[]>>; readonly others: readonly string[] };
}

export interface ProjectionContainer {
	readonly kind: number;
	readonly key: string;
	readonly kinds: readonly number[];
	readonly held: readonly PortableSlotRoute[];
	readonly seats: readonly PortableSeat[];
	readonly tokens: Readonly<Record<number, string>>;
}

export interface PortableReadInput {
	readonly hoisted: Readonly<Record<number, readonly string[]>>;
	readonly querySlots: Readonly<Record<number, readonly QuerySlotEntry[]>>;
	readonly slots: NonNullable<PortableBuildTable['slots']>;
}

export interface PathsEmitInput extends PortableReadInput {
	readonly imports: { readonly values: string };
	readonly fixedText: Readonly<Record<number, string>>;
	readonly entries: Readonly<Record<number, readonly SlotClaim[]>>;
}

export interface ProjectionEmitInput extends PortableReadInput {
	readonly retain?: readonly string[];
	readonly arms: readonly ProjectionArm[];
	readonly containers: readonly ProjectionContainer[];
	readonly grammar: string;
	readonly root: number;
	readonly kindNames: Readonly<Record<number, string>>;
	readonly imports: { readonly values: string; readonly paths: string };
	readonly fixedText: Readonly<Record<number, string>>;
	readonly tokens: Readonly<Record<number, readonly string[]>>;
	readonly readOnly: Readonly<Record<number, readonly { readonly facet: string; readonly slots: readonly string[]; readonly spellings?: Readonly<Record<string, string>> }[]>>;
	readonly meaning: Readonly<Record<number, readonly string[]>>;
	readonly admitsOnlyWhitespace: readonly number[];
	readonly folds: Readonly<Record<number, readonly number[]>>;
	readonly contentTokens: Readonly<Record<number, { readonly facet: string; readonly reads: number }>>;
	readonly entries: Readonly<Record<number, readonly SlotClaim[]>>;
	readonly idPaths: Readonly<Record<number, string>>;
	readonly words: Readonly<Record<number, string>>;
}
