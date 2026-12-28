import type { RenderRule } from '@sittir/model/rule';
import { withGeneratedIdTablesNode, withParseName } from '../../__tests__/helpers/node-map-fixtures.ts';
import { describe, it, expect } from 'vitest';
import { constsEmitInput } from '../consts.ts';
import type { NodeMap } from '../../compiler/types.ts';
import { CHOICE, PATTERN, STRING, SYMBOL } from '@sittir/model/rule-types'; // @rule-type-consts
import {
	AssembledBranch,
	AssembledPattern,
	AssembledKeyword,
	AssembledPunctuation,
	AssembledEnum,
	AssembledNonterminal,
	type AssembledNode
} from '../../compiler/model/node-map.ts';

const BODY: RenderRule = { type: SYMBOL, name: 'x' };

function makeNodeMap(nodes: [string, AssembledNode][]): NodeMap {
	return {
		name: 'test',
		root: null,
		displayUnions: new Map(),
		fixedNameLiterals: {},
		reparseHosts: null,
		fileTypes: [],
		irSurface: undefined!,
		layout: new Set(),
		spelledTrivia: null,
		reservedWordsets: {},
		relaxedKeywords: {},
		polymorphVariants: {},
		fieldAliasMap: {},
		nodes: new Map(nodes),
		nodeByRuleId: new Map(),
		nodeByKindId: new Map(),
		normalizedRules: Object.fromEntries(nodes.map(([kind]) => [kind, BODY])),
		slotByRuleId: new Map(),
		signatures: { signatures: new Map() },
	};
}

// A field's structural role for consts.ts comes entirely from its
// fieldName + values (bitflag/keyword collapsing reads terminal values
// directly) — no owning node or rule is needed to back it.
function field(
	fieldName: string,
	values: readonly { value: string; multiplicity: 'array' | 'nonEmptyArray' }[] = []
): AssembledNonterminal {
	return new AssembledNonterminal({
		values: withParseName(fieldName, values),
		fieldName,
		hasTrailingDelimiter: false,
		hasLeadingDelimiter: false,
		sourceRuleIds: []
	});
}

describe('constsEmitInput', () => {
	it('emits no kind lists, value lists or id tables', () => {
		const nodeMap = makeNodeMap([
			['function_item', withGeneratedIdTablesNode((kindEntries) => new AssembledBranch('function_item', BODY, BODY, { kindEntries, slots: [] }))],
			['identifier', withGeneratedIdTablesNode((kindEntries) => new AssembledPattern('identifier', { type: PATTERN, value: '[a-z]+' }, { kindEntries }))],
			['fn', withGeneratedIdTablesNode((kindEntries) => new AssembledKeyword('fn', { type: STRING, value: 'fn' }, { kindEntries }))],
			['+', withGeneratedIdTablesNode((kindEntries) => new AssembledPunctuation('+', { type: STRING, value: '+' }, { kindEntries }))],
			[
				'visibility',
				withGeneratedIdTablesNode((kindEntries) => new AssembledEnum('visibility', { type: CHOICE, members: [{ type: STRING, value: 'pub' }, { type: STRING, value: 'crate' }] }, { kindEntries }))
			]
		]);
		const input = constsEmitInput({ grammar: 'test', nodeMap });
		expect(Object.keys(input).sort()).toEqual(['bitflags', 'innerKinds']);
	});

	it('emits an enum for a bitflag field (repeat1 of choice-of-literals)', () => {
		const modifiers = field('modifiers', [
			{ value: 'async', multiplicity: 'nonEmptyArray' },
			{ value: 'unsafe', multiplicity: 'nonEmptyArray' },
			{ value: 'const', multiplicity: 'nonEmptyArray' }
		]);
		const node = withGeneratedIdTablesNode((kindEntries) => new AssembledBranch(
			'function_item',
			BODY,
			BODY,
			{ kindEntries, slots: [modifiers] }
		));
		const nodeMap = makeNodeMap([['function_item', node]]);
		const input = constsEmitInput({ grammar: 'test', nodeMap });
		expect(input.bitflags.map(({ name, none, members }) => [name, none, members])).toEqual([
			['Modifiers', false, [{ name: 'Async', shift: 0 }, { name: 'Unsafe', shift: 1 }, { name: 'Const', shift: 2 }]]
		]);
	});

	it('includes None = 0 when repeat allows zero flags', () => {
		const modifiers = field('modifiers', [
			{ value: 'async', multiplicity: 'array' },
			{ value: 'unsafe', multiplicity: 'array' }
		]);
		const node = withGeneratedIdTablesNode((kindEntries) => new AssembledBranch(
			'function_item',
			BODY,
			BODY,
			{ kindEntries, slots: [modifiers] }
		));
		const nodeMap = makeNodeMap([['function_item', node]]);
		const input = constsEmitInput({ grammar: 'test', nodeMap });
		expect(input.bitflags.map(({ none }) => none)).toEqual([true]);
	});

	it('disambiguates bitflag const names when two kinds share a field name', () => {
		const classNode = withGeneratedIdTablesNode((kindEntries) => new AssembledBranch(
			'class_declaration',
			BODY,
			BODY,
			{ kindEntries,
				slots: [
					field('modifiers', [
						{ value: 'public', multiplicity: 'nonEmptyArray' },
						{ value: 'abstract', multiplicity: 'nonEmptyArray' }
					])
				]
			}
		));
		const methodNode = withGeneratedIdTablesNode((kindEntries) => new AssembledBranch(
			'method_definition',
			BODY,
			BODY,
			{ kindEntries,
				slots: [
					field('modifiers', [
						{ value: 'async', multiplicity: 'nonEmptyArray' },
						{ value: 'static', multiplicity: 'nonEmptyArray' }
					])
				]
			}
		));
		const nodeMap = makeNodeMap([
			['class_declaration', classNode],
			['method_definition', methodNode]
		]);
		const input = constsEmitInput({ grammar: 'test', nodeMap });
		expect(input.bitflags.map(({ name }) => name)).toEqual(['ClassDeclarationModifiers', 'MethodDefinitionModifiers']);
	});

	it('PascalCases keyword values with non-identifier characters', () => {
		const visibility = field('visibility', [
			{ value: 'pub', multiplicity: 'nonEmptyArray' },
			{ value: 'pub(crate)', multiplicity: 'nonEmptyArray' }
		]);
		const node = withGeneratedIdTablesNode((kindEntries) => new AssembledBranch(
			'visibility_modifier',
			BODY,
			BODY,
			{ kindEntries, slots: [visibility] }
		));
		const nodeMap = makeNodeMap([['visibility_modifier', node]]);
		const input = constsEmitInput({ grammar: 'test', nodeMap });
		expect(input.bitflags[0]!.members).toEqual([{ name: 'Pub', shift: 0 }, { name: 'PubCrate', shift: 1 }]);
	});

});
