import { describe, expect, it } from 'vitest';
import { foldDisplays } from '../src/fold-displays.ts';

const kind = (display: string, storage: string, terminal = false) => ({ display, storage, terminal });

describe('foldDisplays', () => {
	it('a display over two nonterminal kinds with no rule of its own is a fold', () => {
		const folds = foldDisplays([kind('qualified_identifier', 'scoped_identifier'), kind('qualified_identifier', 'scoped_type_identifier'), kind('block', 'block')]);
		expect([...folds]).toEqual([['qualified_identifier', ['scoped_identifier', 'scoped_type_identifier']]]);
	});

	it('a display over one kind, over terminal kinds, or named like a kind is not', () => {
		const folds = foldDisplays([
			kind('let_chain', '_let_chain'),
			kind('string_fragment', 'double_fragment', true),
			kind('string_fragment', 'single_fragment', true),
			kind('formal_parameters', '_formal_parameters_get'),
			kind('formal_parameters', '_formal_parameters_set'),
			kind('formal_parameters', 'formal_parameters')
		]);
		expect([...folds]).toEqual([]);
	});
});
