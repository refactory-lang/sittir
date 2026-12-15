import type { GeneratedKindEntry } from '../../dsl/symbol-table.ts';
import { CHOICE, FIELD, PATTERN, SEQ, STRING, SYMBOL } from '@sittir/model/rule-types'; // @rule-type-consts
import { describe, expect, it } from 'vitest';
import { emitFrom } from '../../__tests__/helpers/emit-from.ts';
import { AssembledBranch, AssembledEnum, AssembledPattern, AssembledSupertype } from '../../compiler/model/node-map.ts';
import type { AssembledNode } from '../../compiler/model/node-map.ts';
import type { ChoiceRule, SeqRule } from '@sittir/model/rule';
import { flatten } from '../../compiler/flatten.ts';
import { kindIdTablesOf, makeNodeMapWith, withIdTables } from '../../__tests__/helpers/node-map-fixtures.ts';
import { bareAcceptClosure } from '../../compiler/model/from.ts';
import type { KindEnumEntry } from '../../compiler/model/kind-discriminant.ts';

/**
 * Mirrors typescript's `function_declaration.return_type`: the slot admits
 * only the wrapper `type_annotation`, whose sole slot is the `_type`
 * supertype, one member of which is the enum `predefined_type`. A bare
 * member id (`TSKindId.StringKeyword`) given at the parent slot is what the
 * wrapper's slot admits, so rule 5 hoists it through the wrapper exactly as
 * it would a node — which needs the enum's member ids in the wrapper's
 * bare-accept set.
 */
const KIND_ENTRIES: KindEnumEntry[] = [
	{
		id: 1,
		kind: 'string_keyword',
		member: 'StringKeyword',
		symbolName: 'predefined_type',
		literalText: 'string',
		anon: true
	},
	{
		id: 2,
		kind: 'number_keyword',
		member: 'NumberKeyword',
		symbolName: 'predefined_type',
		literalText: 'number',
		anon: true
	},
	{ id: 3, kind: 'identifier', member: 'Identifier' },
	{ id: 4, kind: 'type_annotation', member: 'TypeAnnotation' },
	{ id: 5, kind: 'predefined_type', member: 'PredefinedType' }
];

const DEFAULT_MEMBERS: ChoiceRule['members'] = [
	{ type: STRING, value: 'string' },
	{ type: STRING, value: 'number' }
];

function makeNodeMap(kindEntries: readonly GeneratedKindEntry[], members: ChoiceRule['members'] = DEFAULT_MEMBERS) {
	const wrapperRule: SeqRule<'link'> = {
		type: SEQ,
		members: [
			{ type: STRING, value: ':' },
			{ type: FIELD, name: 'type', content: { type: SYMBOL, name: '_type' } }
		]
	};
	const typeRule: ChoiceRule = {
		type: CHOICE,
		members: [
			{ type: SYMBOL, name: 'identifier' },
			{ type: SYMBOL, name: 'predefined_type' }
		]
	};
	const nodes = new Map<string, AssembledNode>();
	nodes.set('type_annotation', new AssembledBranch('type_annotation', flatten(wrapperRule), flatten(wrapperRule), { kindEntries }));
	nodes.set('identifier', new AssembledPattern('identifier', { type: PATTERN, value: '[a-z]+' }, { kindEntries }));
	nodes.set(
		'predefined_type',
		new AssembledEnum(
			'predefined_type',
			{ type: CHOICE, members },
			{ kindEntries }
		)
	);
	nodes.set('_type', new AssembledSupertype('_type', typeRule, [{ name: 'identifier' }, { name: 'predefined_type' }], { kindEntries }));
	return makeNodeMapWith(nodes);
}

describe('a wrapper over an enum-bearing slot accepts the enum members bare (rule 5)', () => {
	const { nodeMap, generatedIdTables } = withIdTables(makeNodeMap, kindIdTablesOf(KIND_ENTRIES));

	it('the closure names the enum and each of its member kinds', () => {
		const accepted = bareAcceptClosure(nodeMap, KIND_ENTRIES).get('type_annotation');
		expect(accepted).toBeDefined();
		expect([...accepted!]).toEqual(
			expect.arrayContaining(['identifier', 'predefined_type', 'string_keyword', 'number_keyword'])
		);
	});

	it('the emitted _BARE_ACCEPTS row carries the member ids', () => {
		const emitted = emitFrom({ grammar: 'synth', nodeMap, generatedIdTables });
		expect(emitted).toContain('"type_annotation": new Set([1,2,3,5])');
	});

	it("the _ENUMS_OF_MEMBER table names each member id's enums, so a member id is admitted where one of them is", () => {
		const emitted = emitFrom({ grammar: 'synth', nodeMap, generatedIdTables });
		expect(emitted).toContain('const _ENUMS_OF_MEMBER: Record<number, readonly string[] | undefined> = {');
		expect(emitted).toContain('  1: ["predefined_type"],');
		expect(emitted).toContain('  2: ["predefined_type"],');
		expect(emitted).toContain('(_ENUMS_OF_MEMBER[kindId] ?? []).some((e) => leafKinds.includes(e))');
	});

	it("the _ENUM_MEMBER_BY_TEXT table maps each member's text to the enums that carry it and its kind id", () => {
		const emitted = emitFrom({ grammar: 'synth', nodeMap, generatedIdTables });
		expect(emitted).toContain('const _ENUM_MEMBER_BY_TEXT: ReadonlyMap<string, readonly (readonly [enumKind: string, kindId: number])[]> = new Map([');
		expect(emitted).toContain('["number", [["predefined_type",2]]]');
		expect(emitted).toContain('["string", [["predefined_type",1]]]');
	});

	it('a string that is the text of a member of an enum the slot admits resolves to that member before the lexical rank', () => {
		const emitted = emitFrom({ grammar: 'synth', nodeMap, generatedIdTables });
		const member = emitted.indexOf('const member = _ENUM_MEMBER_BY_TEXT.get(v)?.find(([enumKind]) => leafKinds.includes(enumKind));');
		expect(member).toBeGreaterThan(-1);
		expect(emitted).toContain('if (member !== undefined) return member[1] as Admit<T>;');
		expect(member).toBeLessThan(emitted.indexOf('const leaf = _resolveBareText(v, [...leafKinds, ...branchKinds], refused, where);'));
	});

	it("the _ENUM_MEMBER_BY_TEXT table reads each member's text from the enum's stamped member text, not from the catalog row of its id", () => {
		const linked = withIdTables(
			(entries) =>
				makeNodeMap(entries, [
					{ type: SYMBOL, name: 'string_keyword', literal: 'original' } as ChoiceRule['members'][number],
					{ type: STRING, value: 'number' }
				]),
			kindIdTablesOf(KIND_ENTRIES)
		);
		const emitted = emitFrom({ grammar: 'synth', nodeMap: linked.nodeMap, generatedIdTables: linked.generatedIdTables });
		expect(emitted).toContain('["original", [["predefined_type",1]]]');
		expect(emitted).not.toContain('["string", [["predefined_type"');
	});

	it('a number at a kind-enum slot is the discriminant only when it is a kind id the slot stores', () => {
		const emitted = emitFrom({ grammar: 'synth', nodeMap, generatedIdTables });
		expect(emitted).toContain('return typeof v === "number" && stored.includes(v) ? (v as T) : resolve();');
	});
});
