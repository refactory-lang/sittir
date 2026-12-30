import type { KindRefInput } from './guards.ts';
import type { TypesItem } from './types.ts';

export interface CoercerCall {
	readonly coercer: string;
	readonly key?: string;
}

export interface ListCall {
	readonly coercer: string;
	readonly unwraps: boolean;
	readonly takes?: string;
}

export interface RefusedText {
	readonly result: 'refused';
	readonly member?: KindRefInput;
}

export type TextResult =
	| { readonly result: 'id'; readonly member: KindRefInput }
	| { readonly result: 'built'; readonly builder: string; readonly argument: 'text' | 'none' | { readonly member: KindRefInput }; readonly words?: number }
	| { readonly result: 'coerced'; readonly call: CoercerCall }
	| { readonly result: 'given' }
	| RefusedText;

export interface FixedText {
	readonly text: string;
	readonly becomes?: TextResult;
	readonly refusedVerifying?: KindRefInput;
}

export type PatternText = { readonly lexed: string } | { readonly pattern: { readonly constant: string } | { readonly lexed: string }; readonly becomes: TextResult };

export type ScalarResult = 'literal' | 'kindId' | 'given' | 'refused' | CoercerCall;

export type TaggedResult =
	| { readonly result: 'coerced'; readonly coercer: string }
	| { readonly result: 'text'; readonly builder: string; readonly words?: number }
	| { readonly result: 'constant'; readonly member: KindRefInput; readonly text: string }
	| { readonly result: 'textOrConfig'; readonly text: { readonly lexed: string } | CoercerCall; readonly coercer: string };

export interface StoredSlot {
	readonly owner: string;
	readonly key: string;
	readonly many: boolean;
}

export interface SlotFunctionInput {
	readonly kind: 'slotFunction';
	readonly name: string;
	readonly fills?: StoredSlot;
	readonly exported?: true;
	readonly absent: 'given' | 'undefined';
	readonly emptyIsAbsent: boolean;
	readonly nodes: boolean;
	readonly place?: string;
	readonly lone?: { readonly member: KindRefInput; readonly coercer: string };
	readonly ids: readonly KindRefInput[];
	readonly idsPlaced: boolean;
	readonly number: ScalarResult;
	readonly bigint: ScalarResult;
	readonly boolean: ScalarResult;
	readonly booleans?: readonly [whenTrue: KindRefInput, whenFalse: KindRefInput];
	readonly fixed: readonly FixedText[];
	readonly patterns: readonly PatternText[];
	readonly text: TextResult;
	readonly tagged?: TaggedCall;
	readonly config?: TaggedResult;
	readonly list?: ListCall;
	readonly takes: string;
}

export interface ListTestInput {
	readonly kind: 'listTest';
	readonly name: string;
	readonly lists: readonly KindRefInput[];
}

export interface TaggedCall {
	readonly name: string;
	readonly namesSlot: boolean;
}

export interface TaggedFunctionInput extends TaggedCall {
	readonly kind: 'taggedFunction';
	readonly cases: readonly { readonly member: KindRefInput; readonly becomes: TaggedResult }[];
	readonly rest?: TaggedCall;
}

export interface LexedSlot {
	readonly group: string;
	readonly property: string;
	readonly flag: boolean;
}

export interface PatternConstant {
	readonly name: string;
	readonly source: string;
	readonly flags: string;
}

export interface LexedFunctionInput {
	readonly kind: 'lexedFunction';
	readonly name: string;
	readonly pattern: PatternConstant | { readonly constant: string };
	readonly builder: string;
	readonly slots: readonly LexedSlot[];
	readonly options: readonly LexedSlot[];
	readonly direct: boolean;
}

export interface NumberFunctionInput {
	readonly kind: 'numberFunction';
	readonly zero?: { readonly member: KindRefInput } | { readonly builder: string };
	readonly literals: readonly { readonly build: { readonly pattern: string; readonly builder: string } | { readonly lexed: string }; readonly integer: boolean; readonly signed: boolean }[];
}

export interface SpellingPattern {
	readonly kind: 'spellingPattern';
	readonly pattern: PatternConstant;
}

export interface LeadFunctionInput {
	readonly kind: 'leadFunction';
	readonly name: string;
	readonly leads: readonly { readonly pattern: PatternConstant; readonly builder: string }[];
}

export interface ItemFunctionInput {
	readonly kind: 'itemFunction';
	readonly name: string;
	readonly fills?: StoredSlot;
	readonly wrapper: KindRefInput;
	readonly coercer: string;
	readonly key?: string;
	readonly slot?: string;
}

export type CoerceHelper = '_refuse' | '_member' | '_memberVerified' | '_word' | '_text' | '_constant' | '_only' | '_each' | '_hasItems' | '_isConfig' | '_isWrapperConfigOrRefuse' | '_isOwnConfigOrRefuse' | '_refuseUndeclaredKey' | '_led';

export const NUMBER_FUNCTION = '_number';

export interface CoerceHelperItem {
	readonly kind: 'coerceHelper';
	readonly name: CoerceHelper;
}

export interface RefusedWordsImport {
	readonly kind: 'refusedWordsImport';
}

export interface CountedBuilderItem {
	readonly kind: 'countedBuilder';
	readonly name: string;
	readonly builds: KindRefInput | string;
	readonly takes: number;
}

export type CoerceItem = CountedBuilderItem | SlotFunctionInput | ListTestInput | TaggedFunctionInput | LexedFunctionInput | SpellingPattern | LeadFunctionInput | NumberFunctionInput | ItemFunctionInput | CoerceHelperItem | RefusedWordsImport;

export interface CoerceEmitInput {
	readonly items: readonly (TypesItem | CoerceItem)[];
	readonly words: readonly { readonly name: string }[];
}
