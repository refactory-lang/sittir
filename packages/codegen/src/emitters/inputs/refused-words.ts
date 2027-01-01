import type { RefusedWords } from '@semmetree/model/portable-table';

export interface RefusedWordsEmitInput {
	readonly lists: readonly RefusedWords[];
}
