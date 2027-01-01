import type { GeneratedKindEntry } from '../../dsl/symbol-table.ts';
import { CHOICE, PATTERN, STRING, SYMBOL } from '@semmetree/model/rule-types'; // @rule-type-consts
import { describe, expect, it } from 'vitest';
import { emitFrom } from '../../__tests__/helpers/emit-from.ts';
import { looseModule } from '../../__tests__/helpers/loose-module.ts';
import {
	AssembledPattern,
	AssembledList,
	type AssembledNode,
	type SeparatedListElementRule
} from '../../compiler/model/node-map.ts';
import type { RenderRule } from '@semmetree/model/rule';
import {kindIdTablesOf, makeNodeMapWith, withIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import { builtTypeSurfaceOf } from '../factories.ts';
import type { KindEnumEntry } from '../../compiler/model/kind-discriminant.ts';

function makeMemberNodeMap(rule: SeparatedListElementRule, opts: { separatorRule: RenderRule | undefined }, kindEntries: readonly GeneratedKindEntry[]) {
	const nodes = new Map<string, AssembledNode>();
	nodes.set(
		'member_list',
		new AssembledList('member_list', rule, { kindEntries }, { kindEntries,
			separatorRule: opts.separatorRule,
			simplifiedRule: rule,
			renderRule: rule
		})
	);
	nodes.set('member', new AssembledPattern('member', { type: PATTERN, value: '[a-z]+' }, { kindEntries }));
	return makeNodeMapWith(nodes);
}

const KIND_ENTRIES: KindEnumEntry[] = [
	{ id: 1, kind: 'member_list', member: 'MemberList' },
	{ id: 2, kind: 'member', member: 'Member' },
	{ id: 3, kind: 'comma', member: 'Comma', symbolName: ',', literalText: ',', anon: true },
	{ id: 4, kind: 'semi', member: 'Semi', symbolName: ';', literalText: ';', anon: true }
];
const ID_TABLES = kindIdTablesOf(KIND_ENTRIES);

const flat = (text: string): string => text.replace(/\s+/g, ' ');

function emit(nodeMap: ReturnType<typeof makeMemberNodeMap>): string {
	return flat(emitFrom({ grammar: 'test', nodeMap, generatedIdTables: ID_TABLES }));
}

const looseOf = (nodeMap: ReturnType<typeof makeMemberNodeMap>) => looseModule({ grammar: 'test', nodeMap, generatedIdTables: ID_TABLES });

function looseRow(nodeMap: ReturnType<typeof makeMemberNodeMap>): string {
	const surface = builtTypeSurfaceOf(nodeMap.nodes.get('member_list')!, nodeMap, KIND_ENTRIES);
	if (surface === undefined) throw new Error('member_list has no built type surface');
	return surface.looseArgs;
}

const TAKES_ITS_ROW = [
	'export function coerceToMemberList<const A extends T.MemberList.LooseArgs>(...args: RefusingInput<A, T.MemberList.LooseArgs>): ReturnType<typeof F.buildMemberList>;',
	'export function coerceToMemberList(...input: T.MemberList.LooseArgs)'
].join(' ');

describe('from emitter — separatedList', () => {
	it('gives a sole node of its own kind back, with the options set on it, and otherwise builds the items after the options', () => {
		const rule: SeparatedListElementRule = {
			type: SYMBOL,
			name: 'member',
			multiplicity: 'nonEmptyArray',
			separator: { value: { type: STRING, value: ',' }, trailing: 'optional' }
		};
		const { loose, node } = looseOf(withIdTables((kindEntries) => makeMemberNodeMap(rule, { separatorRule: undefined }, kindEntries), ID_TABLES).nodeMap);
		const list = node('MemberList');
		const member = (text: string) => ({ builder: 'buildMember', args: [text] });

		expect(loose.coerceToMemberList!(list)).toBe(list);
		const delimited = Object.assign(node('MemberList'), { $with: { delimiter: (delimiter: unknown) => ({ set: delimiter }) } });
		expect(loose.coerceToMemberList!({ delimiter: 1 }, delimited)).toEqual({ set: 1 });
		expect(loose.coerceToMemberList!('a', 'b')).toEqual({ builder: 'buildMemberList', args: [{}, member('a'), member('b')] });
		expect(loose.coerceToMemberList!({ delimiter: 1 }, ['a'])).toEqual({ builder: 'buildMemberList', args: [{ delimiter: 1 }, member('a')] });
	});

	it('never reads the separator or the delimiter a list node holds', () => {
		const sepChoice: RenderRule = {
			type: CHOICE,
			members: [
				{ type: STRING, value: ',' },
				{ type: STRING, value: ';' }
			]
		};
		const rule: SeparatedListElementRule = {
			type: SYMBOL,
			name: 'member',
			multiplicity: 'nonEmptyArray',
			separator: { value: sepChoice, trailing: 'optional' }
		};
		const { loose, node } = looseOf(withIdTables((kindEntries) => makeMemberNodeMap(rule, { separatorRule: sepChoice }, kindEntries), ID_TABLES).nodeMap);
		const unread = { get: () => expect.unreachable('a stored separator or delimiter was read') };
		const list = Object.defineProperties(node('MemberList'), { _separator: unread, _delimiter: unread });

		expect(loose.coerceToMemberList!(list)).toBe(list);
	});

	it('is built from a config that holds its items under their slot', () => {
		const rule: SeparatedListElementRule = {
			type: SYMBOL,
			name: 'member',
			multiplicity: 'nonEmptyArray',
			separator: { value: { type: STRING, value: ',' }, trailing: 'optional' }
		};
		const { loose, kinds } = looseOf(withIdTables((kindEntries) => makeMemberNodeMap(rule, { separatorRule: undefined }, kindEntries), ID_TABLES).nodeMap);

		expect(loose.coerceToMemberList!({ $type: kinds.MemberList, members: ['a'] })).toEqual({ builder: 'buildMemberList', args: [{}, { builder: 'buildMember', args: ['a'] }] });
	});

	it('requires an element from a non-empty list, with the options object first when it has one', () => {
		const rule: SeparatedListElementRule = {
			type: SYMBOL,
			name: 'member',
			multiplicity: 'nonEmptyArray',
			separator: { value: { type: STRING, value: ',' }, trailing: 'optional' }
		};
		const nodeMap = withIdTables((kindEntries) => makeMemberNodeMap(rule, { separatorRule: undefined }, kindEntries), ID_TABLES).nodeMap;
		const row = looseRow(nodeMap);

		expect(emit(nodeMap)).toContain(TAKES_ITS_ROW);
		expect(row).toMatch(/^\[\.\.\.elements: NonEmptyArgs<[^]*?>\] \| \[options: ListOptions<\{ delimiter\?: [^}]*\}>, \.\.\.elements: NonEmptyArgs</);
		expect(row).toMatch(/\| \[elements: ListItems<NonEmptyArgs<[^]*?>>\] \| \[options: ListOptions<\{ delimiter\?: [^}]*\}>, elements: ListItems<NonEmptyArgs</);
		expect(row).not.toContain('element?:');
	});

	it('lets an empty-capable list with options take the options object as its only argument', () => {
		const rule: SeparatedListElementRule = {
			type: SYMBOL,
			name: 'member',
			multiplicity: 'array',
			separator: { value: { type: STRING, value: ',' }, trailing: 'optional' }
		};
		const nodeMap = withIdTables((kindEntries) => makeMemberNodeMap(rule, { separatorRule: undefined }, kindEntries), ID_TABLES).nodeMap;

		expect(emit(nodeMap)).toContain(TAKES_ITS_ROW);
		expect(looseRow(nodeMap)).toMatch(/^\[\.\.\.elements: [^]*?\] \| \[options: ListOptions<\{ delimiter\?: [^}]*\}>, \.\.\.elements: /);
	});

	it('takes the options object first, with no elements-only form, when the separator has no declared default', () => {
		const sepChoice: RenderRule = {
			type: CHOICE,
			members: [
				{ type: STRING, value: ',' },
				{ type: STRING, value: ';' }
			]
		};
		const rule: SeparatedListElementRule = {
			type: SYMBOL,
			name: 'member',
			multiplicity: 'nonEmptyArray',
			separator: { value: sepChoice, trailing: 'optional' }
		};
		const nodeMap = withIdTables((kindEntries) => makeMemberNodeMap(rule, { separatorRule: sepChoice }, kindEntries), ID_TABLES).nodeMap;
		const row = looseRow(nodeMap);

		expect(emit(nodeMap)).toContain(TAKES_ITS_ROW);
		expect(row.startsWith('[options: ListOptions<{ separator: TSKindId.Comma | TSKindId.Semi; delimiter?: Delimiter.None | Delimiter.Trailing | Delimiter.TrailingIfBroken }>, ...elements: NonEmptyArgs<')).toBe(true);
		expect(row).not.toMatch(/(^|\| )\[(\.\.\.)?elements: /);
	});

	it('types a non-empty list with no options as at least one element, and an empty-capable one as any number', () => {
		const rule = (multiplicity: 'array' | 'nonEmptyArray'): SeparatedListElementRule => ({
			type: SYMBOL,
			name: 'member',
			multiplicity,
			separator: { value: { type: STRING, value: ',' } }
		});
		expect(looseRow(withIdTables((kindEntries) => makeMemberNodeMap(rule('nonEmptyArray'), { separatorRule: undefined }, kindEntries), ID_TABLES).nodeMap)).toMatch(/^\[\.\.\.elements: NonEmptyArgs</);
		expect(looseRow(withIdTables((kindEntries) => makeMemberNodeMap(rule('array'), { separatorRule: undefined }, kindEntries), ID_TABLES).nodeMap)).toMatch(/^\[\.\.\.elements: \([^]*?\)\[\]\]/);
	});
});
