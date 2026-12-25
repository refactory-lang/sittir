import { describe, expect, it } from 'vitest';
import { compileGrammar } from '../../compile.ts';
import { grammarPackage } from '../../../grammars.ts';
import { leadEffectsOf } from '../../../dsl/verbs/effects.ts';
import { accessorClassClashes } from '../accessor-classes.ts';
import { assemblePredicted, predictedRawGrammarOf } from '../../../__tests__/helpers/linked.ts';

const COMPILE_TIMEOUT = 120_000;
const S = (value: string) => ({ type: 'STRING', value });
const sym = (name: string) => ({ type: 'SYMBOL', name });
const field = (name: string, content: unknown) => ({ type: 'FIELD', name, content });
const choice = (...members: unknown[]) => ({ type: 'CHOICE', members });
const repeat = (content: unknown) => ({ type: 'REPEAT', content });

const clashesBesideAList = (wrapped: unknown): readonly string[] =>
	accessorClassClashes(
		assemblePredicted(
			predictedRawGrammarOf({
				source: repeat(choice(sym('holder'), sym('outer'))),
				holder: { type: 'SEQ', members: [S('h'), field('items', repeat(sym('item')))] },
				outer: { type: 'SEQ', members: [S('o'), field('items', sym('wrapper'))] },
				wrapper: wrapped,
				label: { type: 'PATTERN', value: '[A-Z]+' },
				item: { type: 'PATTERN', value: '[a-z]+' }
			})
		).nodeMap
	).map((clash) => clash.name);

describe('accessor value classes', () => {
	it('takes a single node that holds a list and a keyword as a wrapper of the list', () => {
		expect(clashesBesideAList({ type: 'SEQ', members: [field('mode', choice(S('with'), S('assert'))), S('{'), field('elements', repeat(sym('item'))), S('}')] })).toEqual([]);
	});

	it('still flags a single node that holds a list and another node', () => {
		expect(clashesBesideAList({ type: 'SEQ', members: [field('name', sym('label')), S('{'), field('elements', repeat(sym('item'))), S('}')] })).toEqual(['items']);
	});

	it('takes a free text beside one of a few texts as the text both read as, and flags a node beside them', () => {
		const suffixed = (suffix: unknown, other: unknown): readonly string[] =>
			accessorClassClashes(
				assemblePredicted(
					predictedRawGrammarOf({
						source: repeat(choice(sym('whole'), sym('point'))),
						whole: { type: 'TOKEN', content: { type: 'SEQ', members: [field('digits', { type: 'PATTERN', value: '[0-9]+' }), field('suffix', suffix)] } },
						point: other,
						label: { type: 'PATTERN', value: '[A-Z]+' }
					})
				).nodeMap
			).map((clash) => clash.name);
		const listed = choice(S('u8'), S('i8'));
		const free = { type: 'TOKEN', content: { type: 'SEQ', members: [field('digits', { type: 'PATTERN', value: '[0-9]+\\.' }), field('suffix', { type: 'PATTERN', value: '[uif][0-9]+' })] } };
		expect(suffixed(listed, free)).toEqual([]);
		expect(suffixed(listed, { type: 'SEQ', members: [S('.'), field('suffix', sym('label'))] })).toEqual(['suffix']);
	});

	it.each([
		['rust', 'parameters_elements_receiver', ['elements', 'parameters'], []],
		['typescript', 'formal_parameters_elements_receiver', ['declarators', 'elements'], ['declarators']]
	])(
		'%s: a name holds a single beside a list only when the single side is a container, a receiver form by its lead, or the clash is granted',
		async (grammar, receiver, unledClashes, granted) => {
			const { nodeMap, raw } = await compileGrammar({ package: grammarPackage(grammar) });
			const leads = leadEffectsOf(raw.bindingEffects);

			expect(leads.map((lead) => lead.receiver)).toEqual([receiver]);
			expect(accessorClassClashes(nodeMap, leads).map((clash) => clash.name)).toEqual(granted);
			expect(accessorClassClashes(nodeMap).map((clash) => clash.name).sort()).toEqual(unledClashes);
		},
		COMPILE_TIMEOUT
	);
});
