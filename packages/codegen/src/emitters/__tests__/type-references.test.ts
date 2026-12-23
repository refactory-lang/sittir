import { describe, expect, it } from 'vitest';
import { referencesOf, usedImports } from '../type-references.ts';
import { wordsOf } from '../type-expression.ts';
import type { ModuleImport } from '../inputs/types.ts';

describe('the names a types module refers to', () => {
	it('reads a name after a rest operator and not a member after a dot', () => {
		expect(wordsOf('[...NonEmptyArray<string>]')).toEqual(['NonEmptyArray', 'string']);
		expect(wordsOf('Delimiter.None | T.Foo')).toEqual(['Delimiter', 'T']);
	});

	it('finds a name used only inside the member text of an interface', () => {
		const used = referencesOf([{ kind: 'interface', name: 'Surface', exported: true, members: [], verbatimMembers: ['readonly rest: [...NonEmptyArray<string>];'] }]);
		expect(used.names.has('NonEmptyArray')).toBe(true);
	});

	it('keeps the imports whose names are used, and every re-export and export star', () => {
		const candidates: ModuleImport[] = [
			{ kind: 'import', source: '@sittir/types', typeOnly: true, specifiers: [{ name: 'Used' }, { name: 'Unused' }] },
			{ kind: 'import', source: './other.js', typeOnly: true, specifiers: [{ name: 'Gone' }] },
			{ kind: 'import', source: './kinds.js', typeOnly: false, specifiers: [{ name: 'TSKindId' }], reexport: true },
			{ kind: 'namespaceImport', source: './a.js', name: 'T' },
			{ kind: 'namespaceImport', source: './b.js', name: 'F$' },
			{ kind: 'exportStar', source: './types.js' }
		];
		const kept = usedImports(candidates, { names: new Set(['Used', 'T']), qualifiers: new Set(['T']) });
		expect(kept).toEqual([
			{ kind: 'import', source: '@sittir/types', typeOnly: true, specifiers: [{ name: 'Used' }] },
			candidates[2],
			candidates[3],
			candidates[5]
		]);
	});

	it('keeps a namespace import for a qualified reference, and not for a type of the same name', () => {
		const namespace: ModuleImport = { kind: 'namespaceImport', source: './types-internal.js', name: 'T' };
		const bare = referencesOf([{ kind: 'typeAlias', name: 'Trivia', exported: true, type: { kind: 'typeIdentifier', name: 'T' } }]);
		expect(usedImports([namespace], bare)).toEqual([]);
		const qualified = referencesOf([{ kind: 'typeAlias', name: 'Trivia', exported: true, type: { kind: 'qualifiedIdentifier', qualifier: 'T', name: 'Comment' } }]);
		expect(usedImports([namespace], qualified)).toEqual([namespace]);
		const written = referencesOf([{ kind: 'interface', name: 'Surface', exported: true, members: [], verbatimMembers: ['readonly child: T.Comment;'] }]);
		expect(usedImports([namespace], written)).toEqual([namespace]);
	});
});
