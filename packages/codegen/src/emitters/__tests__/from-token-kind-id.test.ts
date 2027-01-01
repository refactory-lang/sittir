import { describe, expect, it } from 'vitest';
import { looseModule, type BuilderCall, type LooseModule } from '../../__tests__/helpers/loose-module.ts';
import { kindIdTablesOf, makeNodeMapWith, withIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import { flatten } from '../../compiler/flatten.ts';
import { AssembledBranch, AssembledPattern, AssembledPunctuation, AssembledSupertype } from '../../compiler/model/node-map.ts';
import type { AssembledNode } from '../../compiler/model/node-map.ts';
import { CHOICE, FIELD, PATTERN, REPEAT, SEQ, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import type { SeqRule } from '@semmetree/model/rule';
import type { KindEnumEntry } from '../../compiler/model/kind-discriminant.ts';

const entries: KindEnumEntry[] = [
	{ id: 1, lexicalRank: 1, kind: 'name', member: 'Name' },
	{ id: 2, lexicalRank: 2, kind: 'number', member: 'Number' },
	{ id: 3, lexicalRank: 3, kind: 'semi', symbolName: ';', literalText: ';', anon: true, member: 'Semi' },
	{ id: 4, lexicalRank: 4, kind: 'call', member: 'Call' },
	{ id: 5, lexicalRank: 5, kind: 'loop', member: 'Loop' },
	{ id: 6, lexicalRank: 6, kind: 'holder', member: 'Holder' }
];

const symbol = (name: string) => ({ type: SYMBOL, name }) as const;

function looseOf(arms: readonly string[], list = false): LooseModule {
	const { nodeMap, generatedIdTables } = withIdTables((kindEntries) => {
		const branch = (name: string, rule: SeqRule<'link'>) => new AssembledBranch(name, flatten(rule), flatten(rule), { kindEntries });
		const callRule: SeqRule<'link'> = { type: SEQ, members: [{ type: STRING, value: 'call' }, { type: FIELD, name: 'target', content: symbol('name') }] };
		const loopRule: SeqRule<'link'> = { type: SEQ, members: [{ type: STRING, value: 'loop' }, { type: FIELD, name: 'target', content: symbol('name') }] };
		const body = list ? { type: REPEAT, content: symbol('stmt') } : symbol('stmt');
		const holderRule = {
			type: SEQ,
			members: [
				{ type: FIELD, name: 'tag', content: symbol('name') },
				{ type: FIELD, name: 'body', content: body }
			]
		} as SeqRule<'link'>;
		const nodes = new Map<string, AssembledNode>();
		nodes.set('name', new AssembledPattern('name', { type: PATTERN, value: '[a-z]+' }, { kindEntries, factoryName: 'name' }));
		nodes.set('number', new AssembledPattern('number', { type: PATTERN, value: '[0-9]+' }, { kindEntries, factoryName: 'number' }));
		nodes.set('semi', new AssembledPunctuation('semi', { type: STRING, value: ';' }, { kindEntries }));
		nodes.set('call', branch('call', callRule));
		nodes.set('loop', branch('loop', loopRule));
		nodes.set('stmt', new AssembledSupertype('stmt', { type: CHOICE, members: arms.map(symbol) }, arms.map((name) => ({ name })), { kindEntries }));
		nodes.set('holder', branch('holder', holderRule));
		return makeNodeMapWith(nodes);
	}, kindIdTablesOf(entries));
	return looseModule({ grammar: 'synth', nodeMap, generatedIdTables });
}

const bodyOf = ({ loose, kinds }: LooseModule, list = false): unknown => {
	const body = list ? 'bodies' : 'body';
	const [config] = (loose.coerceToHolder!({ tag: 'a', [body]: list ? [kinds.Semi] : kinds.Semi }) as BuilderCall).args as [Readonly<Record<string, unknown>>];
	return config[body];
};

describe('the kind id of a fixed token beside many arms of a slot', () => {
	it('is the token when no arm takes a number', () => {
		expect(bodyOf(looseOf(['semi', 'call', 'loop']))).toBe(3);
	});

	it('is the token in a list slot', () => {
		expect(bodyOf(looseOf(['semi', 'call', 'loop'], true), true)).toEqual([3]);
	});

	it('is the token beside an arm that takes a number, as any kind the slot stores', () => {
		expect(bodyOf(looseOf(['semi', 'number', 'call']))).toBe(3);
	});
});
