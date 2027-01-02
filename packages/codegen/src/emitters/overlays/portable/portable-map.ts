import type { HoledSeat, PortableBuildTable } from '@semmetree/model/portable-table';
import type { SlotClaim } from '@semmetree/model/portable-unread';
import type { PortableCondition } from '@semmetree/model/portable-read-table';
import type { GrammarInput, GrammarRoutes, ReadEntry } from '../../../bindings/routes.ts';
import type { KindEnumEntry } from '../../../compiler/model/kind-discriminant.ts';
import type { NodeMap } from '../../../compiler/types.ts';
import { exactReadsOf, exactSetsOf, type ExactReads, type ExactSlots } from './exact.ts';
import { emitGrammarMap, type GrammarMapOutput } from './grammar-map.ts';
import type { WordType } from './id-paths.ts';

export interface PortableMapInput {
	readonly routes: GrammarRoutes;
	readonly input: GrammarInput;
	readonly nodeMap: NodeMap;
	readonly kindEntries: readonly KindEnumEntry[];
	readonly readTest: (entry: ReadEntry) => readonly PortableCondition[];
	readonly table: PortableBuildTable;
	readonly claims: ReadonlyMap<number, readonly SlotClaim[]>;
	readonly holes: readonly HoledSeat[];
	readonly presetCarried: ReadonlySet<ReadEntry>;
	readonly covered: ReadonlySet<ReadEntry>;
	readonly totalIntegerReads: ReadonlySet<number>;
	readonly freeTextClosedBy: ReadonlyMap<ReadEntry, readonly string[]>;
	readonly modifiers: ReadonlyMap<string, readonly string[]>;
	readonly words: ReadonlyMap<string, WordType>;
}

export interface PortableMapOutput extends GrammarMapOutput {
	readonly exact: ExactSlots;
	readonly reads: Pick<ExactReads, 'viewed' | 'textPaths'>;
}

export function emitPortableMap(input: PortableMapInput): PortableMapOutput {
	const reads = exactReadsOf(input);
	const exact = exactSetsOf(input, reads);
	return { ...emitGrammarMap(input, exact), exact: exact.slots, reads };
}
