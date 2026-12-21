export interface VerbatimItem {
	readonly kind: 'verbatim';
	readonly text: string;
}

export type TypesItem = VerbatimItem;

export interface TypesEmitInput {
	readonly items: readonly TypesItem[];
}
