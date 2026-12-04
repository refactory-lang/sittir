import { describe, expect, it } from 'vitest';
import { KINDS, grammarsOf, selectedKinds } from '../src/profile/paired-kinds.ts';

describe('the worker kinds', () => {
	it('leave forced collection out unless asked for', () => {
		expect(selectedKinds(undefined, false)).toEqual(['corpus', 'built', 'construction', 'list']);
		expect(selectedKinds(undefined, true)).toEqual(['corpus', 'built', 'construction', 'list', 'memory', 'held-read', 'held-unread', 'held-dropped']);
		expect(selectedKinds([], false)).toEqual(selectedKinds(undefined, false));
	});

	it('run as named, forced collection among them when named', () => {
		expect(selectedKinds(['held-read'], false)).toEqual(['held-read']);
		expect(() => selectedKinds(['heap'], false)).toThrow('corpus, built');
	});

	it('measure the rust kinds on rust alone, when rust is among the grammars', () => {
		expect(grammarsOf('construction', ['regex', 'rust'])).toEqual(['rust']);
		expect(grammarsOf('memory', ['regex'])).toEqual([]);
		expect(grammarsOf('held-read', ['regex', 'rust'])).toEqual(['regex', 'rust']);
	});

	it('calibrate only the timed kinds', () => {
		expect(Object.entries(KINDS).filter(([, traits]) => !traits.calibrated).map(([kind]) => kind)).toEqual(['memory', 'held-read', 'held-unread', 'held-dropped']);
	});
});
