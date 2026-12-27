import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileForGeneration } from '../../generate.ts';
import { grammarPackage } from '../../grammars.ts';
import { loadPackageIdTables } from '../../compiler/generated-metadata.ts';
import { formatSource } from '../../format-source.ts';
import { isEmitInput } from '../is.ts';
import { bootstrapDir, isBootstrapped } from '../../bootstrap/bootstrap.ts';
import { emitThroughPin } from '../pinned/__tests__/support.ts';

const built = async (grammar: string) => {
	const pkg = grammarPackage(grammar);
	const generatedIdTables = await loadPackageIdTables(pkg);
	const compilation = await compileForGeneration({ package: pkg, generatedIdTables });
	return { pkg, input: isEmitInput({ grammar, nodeMap: compilation.nodeMap, generatedIdTables }) };
};

const member = (name: string) => ({ member: name });
const named = (name: string) => ({ form: 'name', name });
const tree = (base: unknown, members: readonly (readonly [string, string])[]) => ({ form: 'tree', base, members: members.map(([name, value]) => ({ name, value: named(value) })) });

describe('isEmitInput', () => {
	it('states the ordered facts of the scm guards', async () => {
		const { input } = await built('scm');
		expect([input.narrowImport, input.seats, input.varied]).toEqual([true, false, true]);
		expect(input.memberRows).toEqual([
			{ key: member('Definition'), members: ['NamedNodePlain', 'NamedNodeSupertyped', 'AnonymousNode', 'MissingNode', 'Grouping', 'Predicate', 'List', 'FieldDefinition'].map(member), holds: '_holds_definition', ids: [61, 62, 47, 46, 45, 52, 44, 50] },
			{ key: member('NamedNode'), members: ['NamedNodePlain', 'NamedNodeSupertyped'].map(member), holds: '_holds_namedNode', ids: [61, 62] },
			{ key: member('ListElement'), members: ['Capture', 'ListElementQuantifier'].map(member), holds: '_holds_listElement', ids: [39, 54] },
			{ key: member('NamedNodeGroup'), members: ['NamedNodeGroupChildren', 'NamedNodeGroupAnchoredLast'].map(member), holds: '_holds_namedNodeGroup', ids: [63, 64] },
			{ key: member('Quantifier'), members: ['Star', 'Plus', 'Qmark'].map(member), holds: '_holds_quantifier', ids: [2, 3, 4] },
			{ key: member('PredicateType'), members: ['Qmark', 'Bang'].map(member), holds: '_holds_predicateType', ids: [4, 19] }
		]);
		expect(input.idSets).toEqual([
			{ name: '_holds_definition', ids: [61, 62, 47, 46, 45, 52, 44, 50] },
			{ name: '_holds_namedNode', ids: [61, 62] },
			{ name: '_holds_listElement', ids: [39, 54] },
			{ name: '_holds_namedNodeGroup', ids: [63, 64] },
			{ name: '_holds_layout', ids: [25, 26, 27, 28, 29, 30, 31, 32] },
			{ name: '_holds_quantifier', ids: [2, 3, 4] },
			{ name: '_holds_predicateType', ids: [4, 19] }
		]);
		expect(input.formConsts).toEqual([{ name: '_form_StringContent_guard', value: tree({ form: 'kind', test: 'g', ref: member('StringContent') }, [['escapeSequence', '_kind_EscapeSequence_guard']]) }]);
		expect(input.supertypeConsts).toEqual([
			{ name: '_supertype_namedNode_guard', value: tree({ form: 'members', holds: '_holds_namedNode' }, [['plain', '_kind_NamedNodePlain_guard'], ['supertyped', '_kind_NamedNodeSupertyped_guard']]) },
			{ name: '_supertype_listElement_guard', value: tree({ form: 'members', holds: '_holds_listElement' }, [['capture', '_kind_Capture_guard'], ['quantifier', '_kind_ListElementQuantifier_guard']]) },
			{ name: '_supertype_namedNodeGroup_guard', value: tree({ form: 'members', holds: '_holds_namedNodeGroup' }, [['children', '_kind_NamedNodeGroupChildren_guard'], ['anchoredLast', '_kind_NamedNodeGroupAnchoredLast_guard']]) },
			{
				name: '_supertype_definition_guard',
				value: tree({ form: 'members', holds: '_holds_definition' }, [['namedNode', '_supertype_namedNode_guard'], ['anonymousNode', '_kind_AnonymousNode_guard'], ['missingNode', '_kind_MissingNode_guard'], ['grouping', '_kind_Grouping_guard'], ['predicate', '_kind_Predicate_guard'], ['list', '_kind_List_guard'], ['field', '_kind_FieldDefinition_guard']])
			}
		]);
		expect(input.kindConsts.map(({ name }) => name)).toEqual(['_kind_AnonymousNode_guard', '_kind_MissingNode_guard', '_kind_Grouping_guard', '_kind_Predicate_guard', '_kind_List_guard', '_kind_FieldDefinition_guard', '_kind_NamedNodePlain_guard', '_kind_NamedNodeSupertyped_guard', '_kind_Capture_guard', '_kind_ListElementQuantifier_guard', '_kind_NamedNodeGroupChildren_guard', '_kind_NamedNodeGroupAnchoredLast_guard', '_kind_Program_guard', '_kind_EscapeSequence_guard', '_kind_String_guard', '_kind_ImmediateString_guard', '_kind_Parameters_guard', '_kind_Comment_guard', '_kind_NegatedField_guard', '_kind_GroupExpressionArm_guard', '_kind_NamedNodeExpressionArm_guard', '_kind_GroupingGroup_guard', '_kind_Quantifier_guard', '_kind_Identifier_guard', '_kind_ImmediateIdentifier_guard', '_kind_StringContentText_guard', '_kind_PredicateType_guard', '_kind_Anchor_guard']);
		expect(input.kindConsts[0]!.value).toEqual({ form: 'kind', test: 'g', ref: member('AnonymousNode') });
		expect(input.structuralTable.map(({ key }) => key)).toEqual(['program', 'escapeSequence', 'capture', 'string', 'immediateString', 'stringContent', 'parameters', 'comment', 'list', 'grouping', 'missingNode', 'anonymousNode', 'fieldDefinition', 'negatedField', 'predicate', 'listElementQuantifier', 'groupExpressionArm', 'namedNodeExpressionArm', 'groupingGroup', 'namedNodePlain', 'namedNodeSupertyped', 'namedNodeGroupChildren', 'namedNodeGroupAnchoredLast']);
		expect(input.otherTable.map(({ key }) => key)).toEqual(['definition', 'namedNode', 'listElement', 'namedNodeGroup', 'layout', 'quantifier', 'identifier', 'immediateIdentifier', 'stringContentText', 'predicateType', 'anchor']);
		expect(input.otherTable[4]).toEqual({ key: 'layout', value: { form: 'members', holds: '_holds_layout' } });
	}, 120_000);

	it.each(['scm'])('carries every fact of the committed guards of %s', async (grammar) => {
		const { pkg, input } = await built(grammar);
		const committed = readFileSync(join(pkg.dir, 'src', 'is.ts'), 'utf8');
		if (isBootstrapped(bootstrapDir())) expect(await formatSource('src/is.ts', emitThroughPin('src/is.ts', input).text!)).toBe(committed);
	}, 300_000);
});
