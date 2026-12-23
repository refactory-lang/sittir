import { describe, expect, it } from 'vitest';
import { grammarShapeEmitInput } from '../../grammar-shapes/emit-grammar-shape.ts';

describe('the emit input of a grammar shape', () => {
	it('names the constant after the grammar and keeps its rules and supertypes', () => {
		const rules = { program: { type: 'BLANK' } };
		expect(grammarShapeEmitInput('scm', { name: 'query', rules, supertypes: ['_a'], extra: 1 } as never)).toEqual({
			constName: 'scmGrammarShape',
			typeName: 'ScmGrammarShape',
			shape: { name: 'query', rules, supertypes: ['_a'] }
		});
	});

	it('gives a grammar without supertypes an empty list', () => {
		expect(grammarShapeEmitInput('scm', { name: 'query', rules: {} }).shape.supertypes).toEqual([]);
	});
});
