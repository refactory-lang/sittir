import { describe, expect, it } from 'vitest';
import { assemblePredicted } from '../../../__tests__/helpers/linked.ts';
import { buildRuleCatalog } from '../../rule-catalog.ts';
import { terminatorOnlyKinds } from '../layout-kinds.ts';
import type { NodeMap, RawGrammar } from '../../types.ts';

function synthetic(rules: Record<string, unknown>): NodeMap {
	const { rules: catalogRules, ruleCatalog } = buildRuleCatalog(rules as never);
	const raw: RawGrammar = {
		name: 'synth',
		fileTypes: [],
		rules: catalogRules,
		ruleCatalog,
		evaluateSynthesized: new Set<string>(),
		extras: [],
		externals: [],
		supertypes: [],
		factoryInline: [],
		inline: [],
		conflicts: [],
		precedences: [],
		word: null,
		wordMatcher: undefined,
		references: []
	};
	return assemblePredicted(raw).nodeMap;
}

const sym = (name: string) => ({ type: 'SYMBOL', name });
const str = (value: string) => ({ type: 'STRING', value });

describe('a list item that spells only its list terminator', () => {
	it.each(['REPEAT', 'REPEAT1'])('is terminator-only in a %s list', (repeat) => {
		const nodeMap = synthetic({
			source: { type: 'FIELD', name: 'statements', content: { type: repeat, content: { type: 'CHOICE', members: [sym('statement'), sym('empty_statement')] } } },
			statement: { type: 'SEQ', members: [sym('identifier'), str(';')] },
			empty_statement: str(';'),
			identifier: { type: 'PATTERN', value: '[a-z]+' }
		});
		expect([...terminatorOnlyKinds(nodeMap)]).toEqual(['empty_statement']);
	});

	it('is no terminator in a separated list, where an item ends with its text', () => {
		const element = { type: 'CHOICE', members: [sym('range'), sym('rest')] };
		const nodeMap = synthetic({
			source: {
				type: 'FIELD',
				name: 'elements',
				content: { type: 'SEQ', members: [element, { type: 'REPEAT', content: { type: 'SEQ', members: [str(','), element] } }] }
			},
			range: { type: 'SEQ', members: [sym('identifier'), str('..')] },
			rest: str('..'),
			identifier: { type: 'PATTERN', value: '[a-z]+' }
		});
		expect([...terminatorOnlyKinds(nodeMap)]).toEqual([]);
	});
});
