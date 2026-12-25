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

export type NodeRsItem =
	| { readonly kind: 'text'; readonly text: string }
	| ({ readonly kind: 'declaration' } & RustDeclarationInput)
	| ({ readonly kind: 'size' } & SizeAssertionInput);

export interface NodeRsEmitInput {
	readonly items: readonly NodeRsItem[];
}
