import { describe, expect, it } from 'vitest';
import { assemblePredicted, predictedRawGrammarOf } from '../../__tests__/helpers/linked.ts';
import { NO_JOINS } from '../model/join-seams/index.ts';
import { runTemplateEmitter } from '../../emitters/templates.ts';

const sym = (name: string) => ({ type: 'SYMBOL', name });
const str = (value: string) => ({ type: 'STRING', value });
const seq = (...members: unknown[]) => ({ type: 'SEQ', members });
const repeat = (content: unknown) => ({ type: 'REPEAT', content });
const repeat1 = (content: unknown) => ({ type: 'REPEAT1', content });
const token = (content: unknown) => ({ type: 'TOKEN', content });
const pattern = (value: string) => ({ type: 'PATTERN', value });

const modelOf = (dots: unknown) => assemblePredicted(predictedRawGrammarOf({ root: seq(str('from'), sym('dots'), sym('name')), dots, name: pattern('[a-z]+') }));
const slotsOf = (node: unknown): readonly { readonly name: string }[] => (node as { readonly slots?: readonly { readonly name: string }[] }).slots ?? [];

describe('a literal repeated as a whole rule is a count only outside a token', () => {
	it('counts a bare repeat of one literal', () => {
		expect(slotsOf(modelOf(repeat1(str('.'))).nodeMap.nodes.get('dots')).length).toBe(1);
	});

	it.each([
		['a token of a repeated literal', token(repeat1(str('.')))],
		['a token holding a repeated literal', token(seq(str('x'), repeat(str('.'))))]
	])('reads %s as text, with no slot, and writes its template', (_, dots) => {
		const { nodeMap, generatedIdTables } = modelOf(dots);
		expect(slotsOf(nodeMap.nodes.get('dots'))).toEqual([]);
		expect(() => runTemplateEmitter({ nodeMap, generatedIdTables, joins: NO_JOINS } as never)).not.toThrow();
	});
});
