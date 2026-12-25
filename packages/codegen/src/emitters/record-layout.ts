import type { RustArgumentInput } from './inputs/render-module.ts';
import { rustArg } from './rust-arguments.ts';

export const RECORD_HEADER_WORDS = 2;

export const PRESENCE_BITS_PER_WORD = 32;

export type RecordForm = { readonly tag: 'bit' } | { readonly tag: 'count' } | { readonly tag: 'cell'; readonly run: boolean };

export interface RecordField {
	readonly field: string;
	readonly form: RecordForm;
}

export type RecordPlace =
	| { readonly field: string; readonly word: number; readonly bit: number }
	| { readonly field: string; readonly word: number; readonly count: true }
	| { readonly field: string; readonly word: number; readonly run: boolean };

export interface RecordLayout {
	readonly words: number;
	readonly places: readonly RecordPlace[];
}

export function slotRecordForm(presence: boolean, multiple: boolean): RecordForm {
	if (presence) return multiple ? { tag: 'count' } : { tag: 'bit' };
	return { tag: 'cell', run: multiple };
}

export function firstCell(layout: RecordLayout): number {
	return layout.places.reduce((first, place) => ('run' in place ? Math.min(first, place.word) : first), layout.words);
}

export function recordLayoutOf(fields: readonly RecordField[]): RecordLayout {
	const bits = fields.filter(({ form }) => form.tag === 'bit').length;
	const counts = fields.filter(({ form }) => form.tag === 'count').length;
	let nextBit = 0;
	let nextCount = RECORD_HEADER_WORDS + Math.ceil(bits / PRESENCE_BITS_PER_WORD);
	let nextWord = nextCount + counts;
	const places = fields.map(({ field, form }): RecordPlace => {
		if (form.tag === 'count') return { field, word: nextCount++, count: true };
		if (form.tag === 'bit') {
			const at = nextBit++;
			return {
				field,
				word: RECORD_HEADER_WORDS + Math.floor(at / PRESENCE_BITS_PER_WORD),
				bit: at % PRESENCE_BITS_PER_WORD
			};
		}
		return { field, word: nextWord++, run: form.run };
	});
	return { words: nextWord, places };
}

export function recordArgs(place: RecordPlace): RustArgumentInput[] {
	const word = rustArg.named('word', rustArg.number(place.word));
	if ('bit' in place) return [word, rustArg.named('bit', rustArg.number(place.bit))];
	if ('count' in place) return [word, rustArg.path('count')];
	return place.run ? [word, rustArg.path('run')] : [word];
}
