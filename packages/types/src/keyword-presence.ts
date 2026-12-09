/**
 * BooleanKeyword<TText> — brands boolean storage for a keyword-presence
 * position. UntypedNode stores `boolean`; the brand preserves the keyword's
 * literal text so ConfigOf / LooseConfigOf can continue to widen to the
 * ergonomic string form when desired.
 */
export type BooleanKeyword<TText extends string = never> = boolean & {
	readonly __booleanKeyword__?: TText;
};

/** @internal — true when T carries the BooleanKeyword brand key. */
export type IsBooleanKeyword<T> = T extends { readonly __booleanKeyword__?: unknown } ? true : false;

/** @internal — extract the keyword text out of a BooleanKeyword brand. */
export type BooleanKeywordText<T> = T extends { readonly __booleanKeyword__?: infer V } ? V : never;

/**
 * CountedKeyword<TText> — brands number storage for a keyword the grammar
 * repeats: how many times it occurs. UntypedNode stores `number`; the brand
 * keeps the keyword's literal text and tells ConfigOf / LooseConfigOf that
 * the number is a count, not a bare kind id.
 */
export type CountedKeyword<TText extends string = never> = number & {
	readonly __countedKeyword__?: TText;
};

/** @internal — true when T carries the CountedKeyword brand key. */
export type IsCountedKeyword<T> = T extends { readonly __countedKeyword__?: unknown } ? true : false;
