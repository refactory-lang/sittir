import { describe, expect, it } from 'vitest';
import { bootstrapDir, isBootstrapped } from '../../../bootstrap/bootstrap.ts';
import { loadEmitted } from './support.ts';

describe.skipIf(!isBootstrapped(bootstrapDir()))('the refused-words module', () => {
	it('answers why a text is refused, by its words and by the patterns of its tokens', async () => {
		const { refusedWords0, refusedWords1 } = (await loadEmitted('src/refused-words.ts', {
			lists: [
				{ name: 'refusedWords0', words: [['_upper', { pattern: { source: '^[A-Z]+$', flags: 'u' }, reason: 'reads as upper' }], ['if', 'is a reserved word'], ['let', "is this slot's keyword"]] },
				{ name: 'refusedWords1', words: [['if', 'is a reserved word']] }
			]
		})) as Record<string, (text: string) => string | undefined>;
		expect(['if', 'let', 'ABC', 'abc', '_upper'].map(refusedWords0!)).toEqual(['is a reserved word', "is this slot's keyword", 'reads as upper', undefined, undefined]);
		expect(refusedWords1!('ABC')).toBeUndefined();
	}, 150_000);
});
