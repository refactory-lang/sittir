import type { TextRefFormat } from './record-cell.ts';

export interface TextRefFields {
	readonly kind: number;
	readonly entry: number;
	readonly offset: number;
	readonly length: number | undefined;
}

const lengthField = (head: number, { lengthBits }: TextRefFormat): number => head & ((1 << lengthBits) - 1);

export const isWord = (value: number): boolean => value >>> 0 === value;

export function textRefWords(head: number, format: { readonly textRef: TextRefFormat }): 2 | 3 | 4 {
	const field = lengthField(head, format.textRef);
	if (field === format.textRef.whole) return 2;
	return field === format.textRef.extended ? 4 : 3;
}

function malformedTextRef(words: ArrayLike<number>, at: number): string {
	const [entry, offset, length] = [words[at + 1], words[at + 2], words[at + 3]];
	const why = entry === 0 ? 'names no entry' : entry === undefined ? 'ends before its entry' : offset === undefined ? 'ends before its offset' : length === undefined ? 'ends before its length' : `extends a slice of ${length} bytes, which its head holds`;
	return `a TextRef at word ${at} ${why}`;
}

export function decodeTextRef(words: ArrayLike<number>, at: number, format: { readonly textRef: TextRefFormat }): TextRefFields {
	const head = words[at]!;
	const kind = head >>> format.textRef.lengthBits;
	const field = lengthField(head, format.textRef);
	const entry = words[at + 1];
	if (!entry) throw new Error(malformedTextRef(words, at));
	if (field === format.textRef.whole) return { kind, entry, offset: 0, length: undefined };
	const offset = words[at + 2];
	if (offset === undefined) throw new Error(malformedTextRef(words, at));
	if (field !== format.textRef.extended) return { kind, entry, offset, length: field };
	const length = words[at + 3];
	if (length === undefined || length < format.textRef.extended) throw new Error(malformedTextRef(words, at));
	return { kind, entry, offset, length };
}

export function textRefHead(kind: number, length: number | undefined, { textRef: { lengthBits, whole, extended } }: { readonly textRef: TextRefFormat }): number {
	const most = 2 ** (32 - lengthBits) - 1;
	if (!isWord(kind) || kind > most) throw new RangeError(`a TextRef's head holds a kind up to ${most}, not ${kind}`);
	if (length !== undefined && !isWord(length)) throw new RangeError(`a TextRef names no text of ${length} bytes`);
	const field = length === undefined ? whole : length < extended ? length : extended;
	return (kind * 2 ** lengthBits + field) >>> 0;
}

export function writeTextRef(words: { [word: number]: number; fill(word: number): unknown }, at: number, { kind, entry, offset, length }: TextRefFields, format: { readonly textRef: TextRefFormat }): 2 | 3 | 4 {
	const head = textRefHead(kind, length, format);
	if (!isWord(entry) || entry === 0) throw new RangeError(`a TextRef names no entry at ${entry}`);
	if (!isWord(offset) || (length === undefined && offset !== 0)) throw new RangeError(`a TextRef names no ${length === undefined ? 'whole string' : 'text'} from byte ${offset}`);
	words[at] = head;
	words[at + 1] = entry;
	if (length === undefined) return 2;
	words[at + 2] = offset;
	if (length < format.textRef.extended) return 3;
	words[at + 3] = length;
	return 4;
}
