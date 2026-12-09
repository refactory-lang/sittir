import { describe, expect, it } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '../../__tests__/helpers/timeouts.ts';
import { emitReadyModel } from '../../__tests__/helpers/emit-ready-model.ts';
import { narrowedTypeText, supertypeCopyNarrowing } from '../shared.ts';

describe('a hidden supertype copy', async () => {
	const { nodeMap } = await emitReadyModel('typescript');

	it('narrows its source by the kinds it leaves out, grouped where a whole kind is left out', () => {
		expect(supertypeCopyNarrowing('_declaration_without_using', nodeMap)).toEqual({ source: 'declaration', excluding: ['using_declaration'], including: [] });
		expect(supertypeCopyNarrowing('_statement_without_declaration', nodeMap)).toEqual({
			source: 'statement',
			excluding: ['declaration', 'export_statement', 'import_statement'],
			including: []
		});
	});

	it('adds the kinds it holds that its source does not', () => {
		expect(supertypeCopyNarrowing('_method_definition_class_body_member_method', nodeMap)).toEqual({
			source: 'method_definition',
			excluding: [],
			including: ['constructor_declaration']
		});
	});

	it('is no narrowing for an authored supertype', () => {
		expect(supertypeCopyNarrowing('statement', nodeMap)).toBeUndefined();
	});

	it('prints as its source narrowed, under the prefix the module names types by', () => {
		expect(narrowedTypeText('_case_clause_statement', nodeMap, 'T.')).toBe('Exclude<T.Statement, T.ExportStatement | T.ImportAlias | T.ImportStatement | T.UsingDeclaration>');
		expect(narrowedTypeText('_method_definition_class_body_member_method', nodeMap, '')).toBe('(MethodDefinition | ConstructorDeclaration)');
		expect(narrowedTypeText('statement', nodeMap, '')).toBeUndefined();
	});
}, FULL_PIPELINE_TIMEOUT);
