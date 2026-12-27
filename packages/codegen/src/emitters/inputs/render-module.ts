import type { DelimiterMode } from '@sittir/model/rule';
import type { LayoutKindsRef } from '../../compiler/model/layout-kinds.ts';
import type { RecordPlace } from '../record-layout.ts';

export interface RenderHashEmitInput {
	readonly grammar: string;
	readonly renderDir: string;
	readonly hash: string;
}

export interface RecordsEmitInput {
	readonly grammar: string;
	readonly renderDir: string;
	readonly headerWords: number;
	readonly records: readonly { readonly name: string; readonly words: number; readonly places: readonly RecordPlace[] }[];
}

export interface RustTypeInput {
	readonly path?: readonly ['sittir_core'] | readonly ['sittir_core', string];
	readonly name: string;
	readonly args: readonly (RustTypeInput | true)[];
}

export type RustArgumentInput =
	| { readonly tag: 'path'; readonly segments: readonly string[]; readonly absolute?: true }
	| { readonly tag: 'number'; readonly value: number }
	| { readonly tag: 'text'; readonly text: string }
	| { readonly tag: 'kindIds'; readonly ids: readonly number[] }
	| { readonly tag: 'list' | 'tuple' | 'either'; readonly items: readonly RustArgumentInput[] }
	| { readonly tag: 'call'; readonly name: string; readonly args: readonly RustArgumentInput[] }
	| { readonly tag: 'named'; readonly name: string; readonly value: RustArgumentInput };

export interface RustAttributeInput {
	readonly name: string;
	readonly args?: readonly RustArgumentInput[];
}

export interface RustFieldInput {
	readonly attributes: readonly RustAttributeInput[];
	readonly public: boolean;
	readonly name: string;
	readonly type: RustTypeInput;
}

export interface RustVariantInput {
	readonly attributes: readonly RustAttributeInput[];
	readonly name: string;
	readonly payload?: RustTypeInput;
}

export type RustDeclarationInput = { readonly attributes: readonly RustAttributeInput[]; readonly name: string } & (
	| { readonly tag: 'struct'; readonly fields: readonly RustFieldInput[] }
	| { readonly tag: 'enum'; readonly variants: readonly RustVariantInput[] }
);

export interface SizeAssertionInput {
	readonly name: string;
	readonly is: 'exactly' | 'over' | 'within';
	readonly bytes: number;
}

export interface JoinArmInput {
	readonly arm: 'BOTH' | 'PREVIOUS' | 'NEXT' | 'NONE';
	readonly ends?: string;
}

export type RenderTestInput =
	| { readonly tag: 'present'; readonly fields: readonly string[]; readonly inner?: true }
	| { readonly tag: 'kindIn'; readonly field: string; readonly kindIds: readonly number[] };

export type RenderStatementInput =
	| { readonly tag: 'text'; readonly text: string }
	| ({ readonly tag: 'joinArm' } & JoinArmInput)
	| { readonly tag: 'joinsNext' }
	| { readonly tag: 'seam'; readonly kinds: LayoutKindsRef; readonly lexeme?: true }
	| { readonly tag: 'site'; readonly site: string }
	| { readonly tag: 'edge'; readonly kindId: number; readonly side: 'before' | 'after'; readonly flank?: boolean }
	| { readonly tag: 'indent' }
	| { readonly tag: 'dedent'; readonly kinds: LayoutKindsRef }
	| { readonly tag: 'innerGap' }
	| { readonly tag: 'slot'; readonly field: string; readonly unit?: string }
	| { readonly tag: 'write' | 'writeItems'; readonly read: string }
	| {
			readonly tag: 'if';
			readonly arms: readonly { readonly when: RenderTestInput; readonly body: readonly RenderStatementInput[] }[];
			readonly fallback?: readonly RenderStatementInput[];
	  }
	| { readonly tag: 'repeat'; readonly count: string; readonly body: readonly RenderStatementInput[] };

export interface SeparatorSpacingInput {
	readonly stamped?: string;
	readonly site?: string;
}

export interface RenderListInput {
	readonly items?: { readonly read: string; readonly units: string };
	readonly template: string;
	readonly separator: string;
	readonly candidates?: readonly { readonly kindId: number; readonly text: string }[];
	readonly before: SeparatorSpacingInput;
	readonly after: SeparatorSpacingInput;
	readonly leading: { readonly mode: DelimiterMode | 'none'; readonly opensItems?: true };
	readonly trailing: { readonly mode: DelimiterMode | 'none'; readonly singleElement?: { readonly exceptKindIds: readonly number[] }; readonly exceptLastKindIds?: readonly number[] };
	readonly head?: string;
	readonly tail?: string;
	readonly join: JoinArmInput;
}

export type RenderViewInput = { readonly field: string } & (
	| { readonly tag: 'empty' }
	| { readonly tag: 'read'; readonly read: string }
	| { readonly tag: 'template'; readonly read?: string; readonly template: string }
	| { readonly tag: 'presence'; readonly read: string; readonly type: string; readonly variant: string; readonly edged?: true; readonly template: string }
	| ({ readonly tag: 'list' } & RenderListInput)
);

export interface RenderFunctionInput {
	readonly name: string;
	readonly fields: string;
	readonly views: readonly RenderViewInput[];
	readonly body: readonly RenderStatementInput[];
}

export interface LeafFunctionInput {
	readonly name: string;
	readonly fields: string;
	readonly kindId?: number;
	readonly joinsNext?: true;
}

export interface FixedLiteralFunctionInput {
	readonly name: string;
	readonly own?: { readonly kindId: number; readonly depth?: true };
	readonly role: 'Owner' | 'Token';
	readonly body: readonly RenderStatementInput[];
}

export interface ImplSubjectInput {
	readonly type: string;
	readonly view?: true;
}

export type KindOfImplInput = ImplSubjectInput &
	(
		| { readonly by: 'field' }
		| { readonly by: 'kindIds'; readonly kindIds: readonly number[] }
		| { readonly by: 'variants'; readonly arms: readonly { readonly variant: string; readonly holds?: true; readonly kindIds?: readonly number[] }[] }
	);

export type RenderArmInput = { readonly variant: string } & (
	| { readonly tag: 'held'; readonly boxed?: true; readonly tight?: true }
	| { readonly tag: 'fixed'; readonly call: string; readonly edgedKindId?: number; readonly tight?: true; readonly before?: string; readonly after?: string }
	| { readonly tag: 'depth'; readonly delta: number }
	| { readonly tag: 'blank' }
);

export interface RenderMatchInput {
	readonly path: string;
	readonly held: 't' | 'inner';
	readonly arms: readonly RenderArmInput[];
}

export type RenderImplInput = ImplSubjectInput &
	(
		| ({ readonly by: 'variants' } & RenderMatchInput)
		| { readonly by: 'choice' | 'literal'; readonly call: string }
		| { readonly by: 'layout'; readonly fields: string; readonly call: string; readonly kindId?: number; readonly role: 'Owner' | 'Token'; readonly verbatim?: string }
		| { readonly by: 'texts'; readonly arms: readonly { readonly variant: string; readonly text: string; readonly sites?: { readonly before: string; readonly after: string } }[] }
	);

export interface ChoiceFunctionInput extends ImplSubjectInput, RenderMatchInput {
	readonly name: string;
}

export type PrepareImplInput = { readonly type: string } & (
	| { readonly by: 'nothing' }
	| { readonly by: 'function'; readonly call: string }
	| { readonly by: 'variants'; readonly arms: readonly { readonly variant: string; readonly holds?: 'node' | 'edges' }[]; readonly codecOnly?: true }
);

export type SeatTargetImplInput = { readonly type: string } & (
	| { readonly by: 'node'; readonly kindId?: number; readonly through?: { readonly field: string; readonly optional?: true } }
	| { readonly by: 'variants'; readonly arms: readonly { readonly variant: string; readonly edgedKindId?: number }[]; readonly rest: readonly string[] }
);

export interface EdgedImplInput {
	readonly type: string;
	readonly kindId: number;
}

export interface DelimiterTokenImplInput extends ImplSubjectInput {
	readonly fields: string;
	readonly facet: string;
	readonly content?: string;
	readonly gate?: string;
	readonly verbatim: string;
}

export interface SetFacetImplInput {
	readonly type: string;
	readonly facet: string;
}

export interface FromTriviaTextImplInput {
	readonly type: string;
	readonly layouts: readonly { readonly kind: string; readonly variant: string; readonly holdsText?: true }[];
}

export interface TriviaSeamImplInput {
	readonly type: string;
	readonly gaps: readonly { readonly variant: string; readonly kinds: LayoutKindsRef }[];
	readonly depths: readonly { readonly variant: string; readonly delta: number }[];
}

export interface TypeAliasInput {
	readonly name: string;
	readonly type: RustTypeInput;
}

export interface DelimiterSpecInput {
	readonly kind: string;
	readonly kindId: number;
	readonly arms: readonly { readonly text: string; readonly singleLine: boolean }[];
	readonly run?: string;
	readonly maxRun?: number;
	readonly closeLead: string;
	readonly escape?: string;
	readonly freeText: readonly ContentKindInput[];
	readonly excluded: readonly (readonly [number, number])[];
	readonly opened: readonly ContentKindInput[];
	readonly gate?: readonly string[];
}

export interface ContentKindInput {
	readonly kind: string;
	readonly kindId: number;
}

export interface PrepareFunctionInput {
	readonly name: string;
	readonly parts: string;
	readonly rootFlanks?: { readonly fields: readonly string[]; readonly before?: string; readonly after?: string };
	readonly edges?: { readonly kindId: number; readonly before?: string; readonly after?: string };
	readonly gaps: readonly { readonly field: string; readonly key: string }[];
	readonly seats: readonly { readonly field: string; readonly table: string; readonly runs?: { readonly table: string; readonly any: string } }[];
	readonly delimiter?: { readonly site: string; readonly sourceKindId?: number };
	readonly separator?: { readonly type: string; readonly key: string; readonly site: string };
	readonly units: readonly { readonly field: string; readonly site: string }[];
	readonly slots: readonly string[];
	readonly delimiters?: { readonly open: string; readonly close: string; readonly contents: readonly string[]; readonly spec: DelimiterSpecInput };
}

export interface WordMatcherInput {
	readonly ascii: readonly boolean[];
	readonly joinPairs: readonly string[];
}

export interface RenderEntriesInput {
	readonly node: string;
	readonly view: string;
	readonly trivia: string;
}

export type RecordsCodecItem =
	| ({ readonly kind: 'kindOf' } & KindOfImplInput)
	| ({ readonly kind: 'renderImpl' } & RenderImplInput)
	| ({ readonly kind: 'choiceFunction' } & ChoiceFunctionInput)
	| ({ readonly kind: 'delimiterToken' } & DelimiterTokenImplInput)
	| ({ readonly kind: 'renderRecord' } & RenderEntriesInput);

export type NodeRsItem =
	| RecordsCodecItem
	| { readonly kind: 'recordsCodec'; readonly items: readonly RecordsCodecItem[] }
	| { readonly kind: 'head'; readonly grammar: string }
	| ({ readonly kind: 'declaration' } & RustDeclarationInput)
	| ({ readonly kind: 'alias' } & TypeAliasInput)
	| ({ readonly kind: 'prepareImpl' } & PrepareImplInput)
	| ({ readonly kind: 'prepareFunction' } & PrepareFunctionInput)
	| ({ readonly kind: 'seatTarget' } & SeatTargetImplInput)
	| ({ readonly kind: 'edged' } & EdgedImplInput)
	| ({ readonly kind: 'setFacet' } & SetFacetImplInput)
	| ({ readonly kind: 'fromTriviaText' } & FromTriviaTextImplInput)
	| ({ readonly kind: 'triviaSeam' } & TriviaSeamImplInput)
	| ({ readonly kind: 'render' } & RenderFunctionInput)
	| ({ readonly kind: 'renderLeaf' } & LeafFunctionInput)
	| ({ readonly kind: 'renderFixed' } & FixedLiteralFunctionInput)
	| ({ readonly kind: 'wordMatcher' } & WordMatcherInput)
	| { readonly kind: 'dispatch' }
	| ({ readonly kind: 'nodeParts' } & RenderEntriesInput)
	| { readonly kind: 'grammarNodes'; readonly trivia: string; readonly nodes: readonly string[] }
	| ({ readonly kind: 'size' } & SizeAssertionInput);

export interface NodeRsEmitInput {
	readonly items: readonly NodeRsItem[];
}
