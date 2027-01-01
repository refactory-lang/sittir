import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import java from '../src/index.ts';

const portable = await sharedEngine(() => createEngine(java, { api: 'portable' }));
const direct = await sharedEngine(() => createEngine(java));
const rebuilt = (source: string): string => portable.render(portable.build.file(portable.parse(source))).toString();

describe('an import of a module', () => {
	it.each([
		[
			'import module java.base;\n',
			{ $path: 'statement.import.module', argument: { $path: 'identifier.qualified', name: 'base' } }
		],
		['import module m;\n', { $path: 'statement.import.module', argument: 'm' }],
		['import module module;\n', { $path: 'statement.import.module', argument: 'module' }]
	])('%s', (source, statement) => {
		expect(portable.parse(source).statements).toMatchObject([statement]);
		expect(rebuilt(source)).toBe(source);
	});

	it('is built from the name of the module', () => {
		expect(direct.build.moduleImportDeclaration('m').$render().toString()).toBe('import module m;');
	});

	it.each(['import module.x;\n', 'import module.*;\n', 'import static module.x.y;\n'])(
		'%s imports from a package named module',
		(source) => {
			expect(portable.parse(source).statements).toMatchObject([{ $path: 'statement.import' }]);
			expect(rebuilt(source)).toBe(source);
		}
	);

	it.each(['import module java.base.*;\n', 'import static module java.base;\n', 'import module static java.base;\n'])(
		'%s is refused',
		(source) => {
			expect(() => direct.parse(source, { errors: 'throw' })).toThrow();
		}
	);
});
