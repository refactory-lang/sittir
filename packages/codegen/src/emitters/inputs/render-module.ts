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

export type JoinArmMember = 'BOTH' | 'PREVIOUS' | 'NEXT' | 'NONE';

export type RenderTestInput =
	| { readonly tag: 'present'; readonly fields: readonly string[]; readonly inner?: true }
	| { readonly tag: 'kindIn'; readonly field: string; readonly kindIds: readonly number[] };

export type RenderStatementInput =
	| { readonly tag: 'text'; readonly text: string }
	| { readonly tag: 'joinArm'; readonly arm: JoinArmMember }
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
	readonly trailing: { readonly mode: DelimiterMode | 'none'; readonly singleElement?: { readonly exceptKindIds: readonly number[] } };
	readonly head?: string;
	readonly tail?: string;
	readonly join: JoinArmMember;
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

export type LeafFunctionInput = { readonly name: string; readonly kindId?: number } & (
	| { readonly writes: 'text'; readonly fields: string }
	| { readonly writes: 'choice'; readonly type: string }
);

export interface FixedLiteralFunctionInput {
	readonly name: string;
	readonly own?: { readonly kindId: number; readonly depth?: true };
	readonly role: 'Owner' | 'Token';
	readonly body: readonly RenderStatementInput[];
}

export type NodeRsItem =
	| { readonly kind: 'text'; readonly text: string }
	| ({ readonly kind: 'declaration' } & RustDeclarationInput)
	| ({ readonly kind: 'render' } & RenderFunctionInput)
	| ({ readonly kind: 'renderLeaf' } & LeafFunctionInput)
	| ({ readonly kind: 'renderFixed' } & FixedLiteralFunctionInput)
	| ({ readonly kind: 'size' } & SizeAssertionInput);

export interface NodeRsEmitInput {
	readonly items: readonly NodeRsItem[];
}
