import { describe, expect, it } from 'vitest';
import { ALIAS, CHOICE, FIELD, PATTERN, REPEAT, SEQ, STRING, SYMBOL } from '../../../../types/rule-types.ts';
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
const repeat = (content: unknown) => ({ type: REPEAT, content });

const RULES = {
	program: repeat(sym('alias')),
	alias: seq(str('type'), field('name', sym('identifier')), str('='), field('value', choice(sym('identifier'), sym('pair'), { type: ALIAS, content: sym('_entry'), named: true, value: 'entry' })), str(';')),
	_entry: seq(field('key', sym('identifier')), str('=>'), field('item', sym('identifier'))),
	pair: seq(field('left', sym('identifier')), str(':'), field('right', sym('identifier'))),
	identifier: { type: PATTERN, value: '[a-z]+' }
} as never;

const CLAIMS = ['(alias name: (_) @name) @declaration.type.type_alias', '(alias value: (_) @value)'];

const unclaimedOf = async (claims: readonly string[]) => {
	const { nodeMap, generatedIdTables } = buildNodeMap(RULES);
	const kindEntries = collectKindEntries(nodeMap, generatedIdTables);
	const model = slotModelOf(buildNodeModel(nodeMap, generatedIdTables), { rules: RULES, supertypes: [] });
	const input = { grammar: 'g', bindings: await readBindings([...CLAIMS, ...claims].join('\n')), model, textTokens: new Set<string>(), layoutSlots: [], vocabulary: EMPTY_VOCABULARY };
	return emitPortable(input, nodeMap, kindEntries, new Map()).pickDiagnostics.filter((diagnostic) => diagnostic.code === 'portable-kind-unclaimed');
};

describe('a seat kind no claim or container reads', () => {
	it('is named with every route that seats it, a visible alias of a hidden rule included', async () => {
		expect(await unclaimedOf([])).toEqual([
			{ code: 'portable-kind-unclaimed', path: 'declaration.type.type_alias', kinds: ['entry'], holder: 'entry', slot: 'value', slots: ['declaration.type.type_alias.value'] },
			{ code: 'portable-kind-unclaimed', path: 'declaration.type.type_alias', kinds: ['pair'], holder: 'pair', slot: 'value', slots: ['declaration.type.type_alias.value'] }
		]);
	});

	it('is not named once a claim reads it', async () => {
		expect(await unclaimedOf(['(pair left: (_) @left right: (_) @right) @element.pair', '(entry key: (_) @key item: (_) @item) @element.entry'])).toEqual([]);
	});
});
