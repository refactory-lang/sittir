import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import java from '../src/index.ts';

const portable = await sharedEngine(() => createEngine(java, { api: 'portable' }));
const directives = (source: string): unknown =>
	(portable.parse(source).statements![0]! as unknown as { readonly statements: unknown }).statements;
const rebuilt = (source: string): string => portable.render(portable.build.file(portable.parse(source))).toString();

describe('`transitive` before the end of a `requires` is the name of the module', () => {
	it.each([
		['transitive', []],
		['transitive transitive', ['transitive']],
		['static transitive', ['static']]
	])('requires %s', (words, modifiers) => {
		const source = `module m {\n    requires ${words};\n}\n`;
		expect(directives(source)).toMatchObject([
			{
				$path: 'clause.module.requires',
				module: 'transitive',
				...(modifiers.length === 0 ? {} : { $modifiers: modifiers })
			}
		]);
		expect(rebuilt(source)).toBe(source);
	});

	it('keeps each directive of a module on a line of its own', () => {
		expect(rebuilt('module m { requires transitive; exports p; }\n')).toBe(
			'module m {\n    requires transitive;\n    exports p;\n}\n'
		);
	});

	it('is the modifier before another name', () => {
		expect(directives('module m { requires transitive a.b; }\n')).toMatchObject([
			{ $modifiers: ['transitive'], module: { $path: 'identifier.qualified', name: 'b' } }
		]);
	});
});
