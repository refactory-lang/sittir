import { describe, expect, it } from 'vitest';
import { rebuiltItem } from '../pinned-rebuild.ts';

describe('one rebuilt item of a file', () => {
	it('answers the text the pinned builders rendered', () => {
		expect(rebuiltItem('const a = 1;', () => 'const a = 1;')).toEqual({ source: 'const a = 1;', result: { rendered: 'const a = 1;' } });
	});

	it('answers the first line of a refusal instead of failing the whole file', () => {
		const refusing = (): string => {
			throw new Error('this builder refuses its text\nand says more');
		};
		expect(rebuiltItem('const b = 2;', refusing)).toEqual({ source: 'const b = 2;', result: { refused: 'this builder refuses its text' } });
	});
});
