import type { TextRefFormat } from './record-cell.ts';

export interface TextRefFields {
	readonly kind: number;
	readonly entry: number;
	readonly offset: number;
	readonly length: number | undefined;
}

const lengthField = (head: number, { lengthBits }: TextRefFormat): number => head & ((1 << lengthBits) - 1);

export function textRefWords(head: number, format: { readonly textRef: TextRefFormat }): 2 | 3 | 4 {
	const field = lengthField(head, format.textRef);
	if (field === format.textRef.whole) return 2;
	return field === format.textRef.extended ? 4 : 3;
}

export function decodeTextRef(words: ArrayLike<number>, at: number, format: { readonly textRef: TextRefFormat }): TextRefFields {
	const head = words[at]!;
	const kind = head >>> format.textRef.lengthBits;
	const field = lengthField(head, format.textRef);
	const entry = words[at + 1]!;
	if (field === format.textRef.whole) return { kind, entry, offset: 0, length: undefined };
	return { kind, entry, offset: words[at + 2]!, length: field === format.textRef.extended ? words[at + 3]! : field };
}
