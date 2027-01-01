import { describe, expect, it } from 'vitest';
import { referencesOf, usedImports } from '../type-references.ts';
import { genericType, typeIdentifier, typeofType, wordsOf } from '../type-expression.ts';
import type { ModuleImport } from '../inputs/types.ts';
import type { TypeExpression } from '../inputs/type-expression.ts';
import { callValue, nameValue } from '../value-expression.ts';

describe('the names a types module refers to', () => {
	it('reads a name after a rest operator and not a member after a dot', () => {
		expect(wordsOf('[...NonEmptyArray<string>]')).toEqual(['NonEmptyArray', 'string']);
		expect(wordsOf('Delimiter.None | T.Foo')).toEqual(['Delimiter', 'T']);
	});

	it('finds a name used only inside the member text of an interface', () => {
		const used = referencesOf([{ kind: 'interface', name: 'Surface', exported: true, members: [], verbatimMembers: ['readonly rest: [...NonEmptyArray<string>];'] }]);
		expect(used.names.has('NonEmptyArray')).toBe(true);
	});

	it('reads the first segment of a dotted generic name', () => {
		const names = referencesOf([{ kind: 'typeAlias', name: 'R', exported: true, type: genericType('Overlay.Routes', typeIdentifier('Builders')) }]);
		expect([...names.names].sort()).toEqual(['Builders', 'Overlay']);
	});

	it('finds a name used only in a type parameter bound or default', () => {
		const bound = [{ name: 'T', constraint: typeIdentifier('Cap') }];
		const defaulted = [{ name: 'T', default: typeIdentifier('Cap') }];
		for (const typeParameters of [bound, defaulted]) {
			expect(referencesOf([{ kind: 'interface', name: 'Box', exported: true, typeParameters, members: [] }]).names.has('Cap')).toBe(true);
			expect(referencesOf([{ kind: 'typeAlias', name: 'Box', exported: true, typeParameters, type: typeIdentifier('T') }]).names.has('Cap')).toBe(true);
		}
	});

	it('keeps the import of a name the module exports', () => {
		const candidates: ModuleImport[] = [
			{ kind: 'import', source: './routes.js', typeOnly: true, specifiers: [{ name: 'Routes' }, { name: 'Other' }] },
			{ kind: 'exportTypes', names: ['Routes'] }
		];
		expect(usedImports(candidates, { names: new Set(), qualifiers: new Set() })).toEqual([{ kind: 'import', source: './routes.js', typeOnly: true, specifiers: [{ name: 'Routes' }] }, candidates[1]]);
	});

	it('keeps the imports whose names are used, and every re-export and export star', () => {
		const candidates: ModuleImport[] = [
			{ kind: 'import', source: '@semmetree/types', typeOnly: true, specifiers: [{ name: 'Used' }, { name: 'Unused' }] },
			{ kind: 'import', source: './other.js', typeOnly: true, specifiers: [{ name: 'Gone' }] },
			{ kind: 'import', source: './kinds.js', typeOnly: false, specifiers: [{ name: 'TSKindId' }], reexport: true },
			{ kind: 'namespaceImport', source: './a.js', name: 'T', typeOnly: true },
			{ kind: 'namespaceImport', source: './b.js', name: 'F$', typeOnly: true },
			{ kind: 'exportStar', source: './types.js' }
		];
		const kept = usedImports(candidates, { names: new Set(['Used', 'T']), qualifiers: new Set(['T']) });
		expect(kept).toEqual([
			{ kind: 'import', source: '@semmetree/types', typeOnly: true, specifiers: [{ name: 'Used' }] },
			candidates[2],
			candidates[3],
			candidates[5]
		]);
	});

	it('reads the names a constant types and computes, and keeps every export from a module', () => {
		const names = referencesOf([{ kind: 'constant', name: 'ir', exported: true, type: genericType('Ir', typeofType('builders')), value: callValue(nameValue('make'), nameValue('builders')) }]);
		expect([...names.names].sort()).toEqual(['Ir', 'builders', 'make']);
		const exportFrom: ModuleImport = { kind: 'exportFrom', source: './coerce.js', specifiers: [{ name: 'a', local: 'b' }] };
		expect(usedImports([exportFrom], { names: new Set(), qualifiers: new Set() })).toEqual([exportFrom]);
	});

	it('keeps a namespace import for a qualified reference, and not for a type of the same name', () => {
		const namespace: ModuleImport = { kind: 'namespaceImport', source: './types-internal.js', name: 'T', typeOnly: true };
		const bare = referencesOf([{ kind: 'typeAlias', name: 'Trivia', exported: true, type: { kind: 'typeIdentifier', name: 'T' } }]);
		expect(usedImports([namespace], bare)).toEqual([]);
		const qualified = referencesOf([{ kind: 'typeAlias', name: 'Trivia', exported: true, type: { kind: 'qualifiedIdentifier', qualifier: 'T', name: 'Comment' } }]);
		expect(usedImports([namespace], qualified)).toEqual([namespace]);
		const written = referencesOf([{ kind: 'interface', name: 'Surface', exported: true, members: [], verbatimMembers: ['readonly child: T.Comment;'] }]);
		expect(usedImports([namespace], written)).toEqual([namespace]);
	});

	it('keeps a namespace import that code names without a dot', () => {
		const namespace: ModuleImport = { kind: 'namespaceImport', source: './raw.js', name: 'Raw', typeOnly: false };
		expect(usedImports([namespace], referencesOf([{ kind: 'text', site: 'preamble', text: 'const F = Raw as typeof Raw;' }]))).toEqual([namespace]);
		expect(usedImports([namespace], referencesOf([{ kind: 'function', name: 'f', writer: 'keyword', overloads: [], implementation: { parameters: [], returnType: { kind: 'predefinedType', name: 'undefined' } }, body: ['  register(Raw);'] }]))).toEqual([namespace]);
	});

	it('keeps a namespace import for a dotted generic name and for a typeof', () => {
		const namespace: ModuleImport = { kind: 'namespaceImport', source: './groups.js', name: 'Overlay', typeOnly: true };
		const aliasOf = (type: TypeExpression) => referencesOf([{ kind: 'typeAlias', name: 'R', exported: true, type }]);
		expect(usedImports([namespace], aliasOf(genericType('Overlay.Routes', typeIdentifier('B'))))).toEqual([namespace]);
		expect(usedImports([namespace], aliasOf(typeofType('Overlay')))).toEqual([namespace]);
		expect(usedImports([namespace], aliasOf(genericType('Overlay', typeIdentifier('B'))))).toEqual([]);
	});
});
