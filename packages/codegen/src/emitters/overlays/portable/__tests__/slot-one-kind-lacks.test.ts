import { describe, expect, it } from 'vitest';
import { CHOICE, FIELD, PATTERN, REPEAT, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types';
import { buildNodeMap } from '../../../../__tests__/helpers/synth-node-map.ts';
import { EMPTY_VOCABULARY } from '../../../../__tests__/helpers/vocabulary.ts';
import { readBindings, slotModelOf } from '../../../../bindings/index.ts';
import { collectKindEntries } from '../../../../compiler/model/kind-discriminant.ts';
import { buildNodeModel } from '../../../node-model.ts';
import { emitPortable } from '../index.ts';

const sym = (name: string) => ({ type: SYMBOL, name });
const str = (value: string) => ({ type: STRING, value });
const seq = (...members: readonly unknown[]) => ({ type: SEQ, members });
const field = (name: string, content: unknown) => ({ type: FIELD, name, content });
const choice = (...members: readonly unknown[]) => ({ type: CHOICE, members });
const optional = (content: unknown) => choice(content, { type: 'BLANK' });

const PATH = 'identifier.dotted';
const name = field('name', sym('identifier'));
const qualifiedBy = (kind: string) => seq(field('qualifier', sym(kind)), str('.'));
const KINDS = ['a_single', 'b_qualified', 'c_dotted'] as const;
const CLAIMS = ['(group) @expression.group', '(index) @expression.index', ...KINDS.flatMap((kind) => [`(${kind}) @${PATH}`, `(${kind} name: (_) @name)`, ...(kind === 'a_single' ? [] : [`(${kind} qualifier: (_) @qualifier)`])])];

const testsWith = async (qualifier: string) => {
	const rules = {
		program: { type: REPEAT, content: choice(sym('one'), sym('any'), sym('two')) },
		one: seq(str('one'), field('held', sym('a_single'))),
		any: seq(str('any'), field('held', sym('c_dotted'))),
		two: seq(str('two'), field('held', sym('b_qualified'))),
		a_single: seq(str('!'), name),
		b_qualified: seq(qualifiedBy(qualifier), name),
		c_dotted: seq(optional(qualifiedBy('group')), name),
		group: seq(str('('), field('content', sym('identifier')), str(')')),
		index: seq(str('['), field('content', sym('identifier')), str(']')),
		identifier: { type: PATTERN, value: '[a-z]+' }
	} as never;
	const { nodeMap, generatedIdTables } = buildNodeMap(rules);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), { rules, supertypes: [] });
	const input = { grammar: 'g', bindings: await readBindings(CLAIMS.join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY };
	const { arms } = emitPortable(input, nodeMap, kindEntries, new Map()).emit.table.paths[PATH]!;
	const id = (kind: string) => kindEntries.find((entry) => entry.kind === kind)!.id;
	return { id, tests: Object.fromEntries(arms.map(({ builder, when }) => [builder, when])) };
};

describe('kinds of one path, one of which lacks a slot the others hold', () => {
	it('need only what every kind with that slot needs, where the slot tells them from the one without it', async () => {
		const { tests } = await testsWith('group');
		expect(tests).toEqual({
			aSingle: [{ absent: ['qualifier'], required: ['name'] }],
			bQualified: [{ absent: [], required: ['name', 'qualifier'] }],
			cDotted: [{ absent: [], required: ['name'] }]
		});
	});

	it('are told apart by the kinds the slot holds', async () => {
		const { id, tests } = await testsWith('index');
		expect(tests).toEqual({
			aSingle: [{ absent: ['qualifier'], required: ['name'] }],
			bQualified: [{ slot: 'qualifier', kinds: [id('index')] }, { absent: [], required: ['name', 'qualifier'] }],
			cDotted: [{ slot: 'qualifier', kinds: [id('group')] }, { absent: [], required: ['name'] }]
		});
	});
});
