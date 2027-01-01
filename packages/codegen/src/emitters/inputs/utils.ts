import type { StructureRow } from '@semmetree/types';

export interface WhitespaceFactsInput {
	readonly run: { readonly source: string; readonly flags: string };
	readonly kindIdByText: readonly (readonly [text: string, kindId: number])[];
}

export interface TriviaFactsInput {
	readonly kinds: readonly string[];
	readonly rebuildWrappers: readonly number[];
	readonly layout: readonly number[];
	readonly innerRegions: readonly (readonly [kindId: number, regions: readonly string[]])[];
	readonly namedUnits: readonly number[];
	readonly whitespace?: WhitespaceFactsInput;
}

export type QueryPlaceInput = { readonly word: number } & ({ readonly run: boolean } | { readonly bit: number } | { readonly count: true });

export interface QuerySlotInput {
	readonly accessor: string;
	readonly slot: number;
	readonly keyword?: string;
	readonly storageKey: string;
	readonly keywordKind?: number;
	readonly blank?: true;
	readonly spellings?: Readonly<Record<string, string>>;
	readonly held?: readonly number[];
	readonly named?: readonly number[];
	readonly place?: QueryPlaceInput;
	readonly through?: { readonly steps: readonly (readonly [kind: number, slot: number])[]; readonly items: number };
}

export interface UtilsEmitInput {
	readonly typeMap: string;
	readonly trivia: TriviaFactsInput;
	readonly querySlots: readonly (readonly [kindId: number, slots: readonly QuerySlotInput[]])[];
	readonly structure: readonly (readonly [kindId: number, row: StructureRow])[];
}
