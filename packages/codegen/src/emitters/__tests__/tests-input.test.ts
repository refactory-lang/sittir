import { describe, expect, it } from 'vitest';
import { assemblePredicted, predictedRawGrammarOf } from '../../__tests__/helpers/linked.ts';
import { nodeTestsEmitInput } from '../test.ts';
import { callValue, dottedValue, memberValue, nameValue, stringValue } from '../value-expression.ts';

const node = () => nameValue('node');
const built = (grammarKinds: Record<string, unknown>) => assemblePredicted(predictedRawGrammarOf(grammarKinds as never));

const wordRules = {
	root: { type: 'SEQ', members: [{ type: 'STRING', value: 'start' }, { type: 'SYMBOL', name: 'word' }] },
	word: { type: 'PATTERN', value: '[a-z]+' }
};

describe('nodeTestsEmitInput', () => {
	it('states a leaf block as data', () => {
		const { nodeMap, generatedIdTables } = built(wordRules);
		const { blocks, untested } = nodeTestsEmitInput({ grammar: 'synth', nodeMap, generatedIdTables });

		expect(untested).toEqual([]);
		expect(blocks.find((block) => block.title === 'word')).toEqual({
			title: 'word',
			cases: [
				{
					title: 'factory produces correct type',
					statements: [
						{ kind: 'boundValue', name: 'node', value: callValue(dottedValue('ir', 'word'), stringValue('test')) },
						{ kind: 'expectation', actual: memberValue(node(), '$type'), matcher: { kind: 'toBe', value: dottedValue('TSKindId', 'Word') } },
						{ kind: 'builtNodeCheck', node: 'node' },
						{ kind: 'expectation', actual: callValue(memberValue(node(), '$text')), matcher: { kind: 'toBe', value: stringValue('test') } }
					]
				}
			]
		});
	});

	it('marks every block of a known-failing kind with its reason', () => {
		const { nodeMap, generatedIdTables } = built(wordRules);
		const { blocks } = nodeTestsEmitInput({ grammar: 'synth', nodeMap, generatedIdTables, expectTestFailures: { word: 'reads nothing' } });

		expect(blocks.find((block) => block.title === 'word')?.knownFailure).toBe('reads nothing');
		expect(blocks.filter((block) => block.title !== 'word').every((block) => block.knownFailure === undefined)).toBe(true);
	});

	it('skips no block for an empty reason', () => {
		const { nodeMap, generatedIdTables } = built(wordRules);
		const { blocks } = nodeTestsEmitInput({ grammar: 'synth', nodeMap, generatedIdTables, expectTestFailures: { word: '' } });

		expect(blocks.filter((block) => block.knownFailure !== undefined)).toEqual([]);
	});

	it('gives a config argument as an object of values', () => {
		const { nodeMap, generatedIdTables } = built(wordRules);
		const { blocks } = nodeTestsEmitInput({ grammar: 'synth', nodeMap, generatedIdTables });
		const [first] = blocks.find((block) => block.title === 'root')!.cases[0]!.statements;

		expect(first).toMatchObject({ kind: 'boundValue', value: { kind: 'callValue', callee: dottedValue('ir', 'root') } });
		expect(JSON.stringify(first)).not.toContain('"verbatimValue"');
	});
});
