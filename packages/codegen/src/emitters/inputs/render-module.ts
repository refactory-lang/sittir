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
	readonly args: readonly RustTypeInput[];
}

export interface RustAttributeInput {
	readonly name: string;
	readonly args?: string;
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
