import { describe, expect, it } from 'vitest';
import { FULL_PIPELINE_TIMEOUT } from '@semmetree/model/timeouts';
import { emitReadyModel } from '../../__tests__/helpers/emit-ready-model.ts';
import { narrowedType, narrowedTypeText, supertypeCopyNarrowing } from '../shared.ts';
import { genericType, parenthesizedType, qualifiedIdentifier, typeIdentifier, unionType } from '../type-expression.ts';

describe('a hidden supertype copy', async () => {
	const { nodeMap } = await emitReadyModel('typescript');
	const rust = await emitReadyModel('rust');
	const WIDER_COPY = '_declaration_statement_impl_item';

	it('narrows its source by the kinds it leaves out, grouped where a whole kind is left out', () => {
		expect(supertypeCopyNarrowing('_declaration_without_using', nodeMap)).toEqual({ source: 'declaration', excluding: ['using_declaration'], including: [] });
		expect(supertypeCopyNarrowing('_statement_without_declaration', nodeMap)).toEqual({
			source: 'statement',
			excluding: ['declaration', 'export_statement', 'import_statement'],
			including: []
		});
	});

	it('adds the kinds it holds that its source does not', () => {
		expect(supertypeCopyNarrowing(WIDER_COPY, rust.nodeMap)).toEqual({ source: '_declaration_statement', excluding: ['function_item'], including: ['method_declaration'] });
	});

	it('is no narrowing for an authored supertype', () => {
		expect(supertypeCopyNarrowing('statement', nodeMap)).toBeUndefined();
	});

	it('prints as its source narrowed, under the prefix the module names types by', () => {
		expect(narrowedTypeText('_case_clause_statement', nodeMap, 'T.')).toBe('Exclude<T.Statement, T.ExportStatement | T.ImportAlias | T.ImportStatement | T.UsingDeclaration>');
		expect(narrowedTypeText(WIDER_COPY, rust.nodeMap, '')).toBe('(Exclude<DeclarationStatement, FunctionItem> | MethodDeclaration)');
		expect(narrowedTypeText('statement', nodeMap, '')).toBeUndefined();
	});

	it('is the same narrowing as a type expression, its names qualified by the prefix', () => {
		const t = (name: string) => qualifiedIdentifier('T', name);
		expect(narrowedType('_case_clause_statement', nodeMap, 'T.')).toEqual(genericType('Exclude', t('Statement'), unionType([t('ExportStatement'), t('ImportAlias'), t('ImportStatement'), t('UsingDeclaration')])));
		expect(narrowedType(WIDER_COPY, rust.nodeMap, '')).toEqual(
			parenthesizedType(unionType([genericType('Exclude', typeIdentifier('DeclarationStatement'), typeIdentifier('FunctionItem')), typeIdentifier('MethodDeclaration')]))
		);
		expect(narrowedType('statement', nodeMap, '')).toBeUndefined();
	});
}, FULL_PIPELINE_TIMEOUT);
