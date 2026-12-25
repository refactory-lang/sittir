import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allGrammars, grammarPackageDir } from '@sittir/codegen/grammars';
import { PORTABLE_MAP_FILE } from '@sittir/model/grammars';
import { censusChanges, inputCensus, inputExceptions, type InputCensus, type InputExceptions } from '../src/portable/input-census.ts';

const EXCEPTIONS = inputExceptions();

describe("the type of a portable build function takes the inputs the function builds, over inputs made from the corpus's own reads", () => {
	it('lists the exceptions of every grammar with a portable map', () => {
		const mapped = allGrammars().filter((grammar) => existsSync(join(grammarPackageDir(grammar), 'src', PORTABLE_MAP_FILE)));
		expect(Object.keys(EXCEPTIONS).sort()).toEqual([...mapped].sort());
	});

	for (const [grammar, exceptions] of Object.entries(EXCEPTIONS))
		it(`${grammar}: but for the exceptions listed`, async () => {
			const census = await inputCensus(grammar);
			expect(census.taken).toBeGreaterThan(0);
			expect(censusChanges(census, exceptions)).toEqual([]);
		}, 150_000);

	it('names a difference that is not listed, a listed one that is gone, and a function whose reads came or went', () => {
		const row = (at: string) => ({ at, how: 'left out', input: '{}', refusal: 'refused' });
		const census: InputCensus = { grammar: 'demo', paths: 3, taken: 1, refused: 1, unread: ['c', 'd'], onlyType: [row('a.x'), row('a.x'), row('a.y')], onlyBuild: [row('b')] };
		const none = { onlyType: {}, onlyBuild: {} };
		const listed: InputExceptions = { onlyType: { why: ['a.x', 'a.z'] }, onlyBuild: {}, everyRead: { ...none, onlyType: { why: ['a.y'] } }, unread: ['c', 'e'] };
		const unread = ["no corpus source reads as d, so its build function isn't compared", 'a corpus source reads as e now: take it off the list'];
		const own = ['only the type takes a.z no longer: take it off the list', 'only the build takes b (left out): {}\n    refused'];
		expect(censusChanges(census, listed)).toEqual(['only the type takes a.y (left out): {}\n    refused', ...own, ...unread]);
		expect(censusChanges(census, listed, true)).toEqual([...own, ...unread]);
	});
});
