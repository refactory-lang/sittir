export type RuntimeRule = { readonly type: string };

export function isPrecWrapperType(t: string): boolean {
	return t === 'PREC' || t === 'PREC_LEFT' || t === 'PREC_RIGHT' || t === 'PREC_DYNAMIC' || t === 'RESERVED';
}
