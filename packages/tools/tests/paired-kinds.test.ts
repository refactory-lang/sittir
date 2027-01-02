import { describe, expect, it } from 'vitest';
import { KINDS, grammarsOf, rowName, selectedKinds } from '../src/profile/paired-kinds.ts';
import { kindsOfRows } from '../src/profile/paired-workloads.ts';

describe('the worker kinds', () => {
	it('leave forced collection out unless asked for', () => {
		expect(selectedKinds(undefined, false)).toEqual(['corpus', 'built', 'construction', 'list', 'commented-list', 'render', 'hydration']);
		expect(selectedKinds(undefined, true)).toEqual(['corpus', 'built', 'construction', 'list', 'commented-list', 'render', 'hydration', 'memory', 'held-read', 'held-unread', 'held-dropped', 'rebuilt-flat', 'rebuilt-nested']);
		expect(selectedKinds([], false)).toEqual(selectedKinds(undefined, false));
	});

	it('run as named, forced collection among them when named', () => {
		expect(selectedKinds(['held-read'], false)).toEqual(['held-read']);
		expect(() => selectedKinds(['heap'], false)).toThrow('corpus, built');
	});

	it("take the version's own validator and the library's memory only when named", () => {
		expect(selectedKinds(['validation', 'library'], false)).toEqual(['validation', 'library']);
		expect(KINDS.validation.ownSampler).toBe("version's own validator");
	});

	it('time the edits in place only when named, each step a row of its own', () => {
		expect(selectedKinds(['update'], false)).toEqual(['update']);
		expect(rowName('update', 'update.6400 updated items.renameAfterPrintMs')).toBe('update:renameAfterPrintMs');
	});

	it('time a write to the last slot only when named, each way to write it a row of its own', () => {
		expect(selectedKinds(undefined, true)).not.toContain('last-slot');
		expect(rowName('last-slot', 'last-slot.2000 written methods.draftMs')).toBe('last-slot:draftMs');
	});

	it('time the plain names only when named, each builder a row of its own', () => {
		expect(selectedKinds(undefined, true)).not.toContain('names');
		expect(rowName('names', 'names.20000 plain names.portableMs')).toBe('names:portableMs');
	});

	it('time a build with listed modifiers only when named, each way to name them a row of its own', () => {
		expect(selectedKinds(undefined, true)).not.toContain('modifiers');
		expect(rowName('modifiers', 'modifiers.4000 functions with modifiers.writtenMs')).toBe('modifiers:writtenMs');
	});

	it('measure the rust kinds on rust alone, when rust is among the grammars', () => {
		expect(grammarsOf('construction', ['regex', 'rust'])).toEqual(['rust']);
		expect(grammarsOf('memory', ['regex'])).toEqual([]);
		expect(grammarsOf('rebuilt-nested', ['regex', 'rust'])).toEqual(['rust']);
		expect(grammarsOf('held-read', ['regex', 'rust'])).toEqual(['regex', 'rust']);
	});

	it('calibrate only the timed kinds', () => {
		expect(Object.entries(KINDS).filter(([, traits]) => !traits.calibrated).map(([kind]) => kind)).toEqual(['memory', 'held-read', 'held-unread', 'held-dropped', 'rebuilt-flat', 'rebuilt-nested', 'library']);
	});

	it("name a row by its last part, a kind's steps by the kind and the step", () => {
		expect(rowName('corpus', 'corpus.queryMs')).toBe('queryMs');
		expect(rowName('render', 'render.fixtureRenderMs')).toBe('fixtureRenderMs');
		expect(rowName('construction', 'construction.2000 distinct name.buildMs')).toBe('construction:buildMs');
		expect(rowName('validation', 'validation.read-render-parse.validatorMs')).toBe('validation:validatorMs');
	});

	it('take the kinds named rows need, in kind order', async () => {
		expect(await kindsOfRows(['validation:validatorMs', 'recordParseMs', 'construction:buildMs', 'queryMs', 'fixtureRenderMs', 'oneGrammarRssBytes'])).toEqual([
			'corpus',
			'construction',
			'render',
			'hydration',
			'validation',
			'library'
		]);
		expect(await kindsOfRows(['builtTextRereadMs'])).toEqual(['built']);
		await expect(kindsOfRows(['corpus:queryMs'])).rejects.toThrow('corpus:queryMs names no kind whose rows are steps');
	});
});
