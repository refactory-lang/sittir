import { describe, expect, it } from 'vitest';
import { referencedNames, usedImports } from '../type-references.ts';
import { genericType, typeIdentifier, wordsOf } from '../type-expression.ts';
import type { ModuleImport } from '../inputs/types.ts';

describe('the names a types module refers to', () => {
	it('reads a name after a rest operator and not a member after a dot', () => {
		expect(wordsOf('[...NonEmptyArray<string>]')).toEqual(['NonEmptyArray', 'string']);
		expect(wordsOf('Delimiter.None | T.Foo')).toEqual(['Delimiter', 'T']);
	});

	it('finds a name used only inside the member text of an interface', () => {
		const names = referencedNames([{ kind: 'interface', name: 'Surface', exported: true, members: [], verbatimMembers: ['readonly rest: [...NonEmptyArray<string>];'] }]);
		expect(names.has('NonEmptyArray')).toBe(true);
	});

	it('reads the first segment of a dotted generic name', () => {
		const names = referencedNames([{ kind: 'typeAlias', name: 'R', exported: true, type: genericType('Overlay.Routes', typeIdentifier('Builders')) }]);
		expect([...names].sort()).toEqual(['Builders', 'Overlay']);
	});

	it('keeps the import of a name the module exports', () => {
		const candidates: ModuleImport[] = [
			{ kind: 'import', source: './routes.js', typeOnly: true, specifiers: [{ name: 'Routes' }, { name: 'Other' }] },
			{ kind: 'exportTypes', names: ['Routes'] }
		];
		expect(usedImports(candidates, new Set())).toEqual([{ kind: 'import', source: './routes.js', typeOnly: true, specifiers: [{ name: 'Routes' }] }, candidates[1]]);
	});

	it('keeps the imports whose names are used, and every re-export and export star', () => {
		const candidates: ModuleImport[] = [
			{ kind: 'import', source: '@sittir/types', typeOnly: true, specifiers: [{ name: 'Used' }, { name: 'Unused' }] },
			{ kind: 'import', source: './other.js', typeOnly: true, specifiers: [{ name: 'Gone' }] },
			{ kind: 'import', source: './kinds.js', typeOnly: false, specifiers: [{ name: 'TSKindId' }], reexport: true },
			{ kind: 'namespaceImport', source: './a.js', name: 'T', typeOnly: true },
			{ kind: 'namespaceImport', source: './b.js', name: 'F$', typeOnly: true },
			{ kind: 'exportStar', source: './types.js' }
		];
		const kept = usedImports(candidates, new Set(['Used', 'T']));
		expect(kept).toEqual([
			{ kind: 'import', source: '@sittir/types', typeOnly: true, specifiers: [{ name: 'Used' }] },
			candidates[2],
			candidates[3],
			candidates[5]
		]);
	});
});
