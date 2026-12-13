export type SeparatorSide = 'before' | 'after';

export type SeamRole = 'before' | 'element';

export type FlankSide = 'start' | 'end';

export type SpacingAddress =
	| { readonly at: 'separator'; readonly token: string; readonly side?: SeparatorSide }
	| { readonly at: 'seam'; readonly token: string; readonly side: SeparatorSide }
	| { readonly at: 'flank'; readonly kind: string; readonly side: FlankSide };

export type SeamAddress = Extract<SpacingAddress, { readonly at: 'seam' }>;

export const INDENT_TEXT = '\u{FDD0}\n';

export const DEDENT_TEXT = '\u{FDD1}\n';
