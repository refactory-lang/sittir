import { describe, expect, it } from 'vitest';
import { pruneUnusedImports } from '../shared.ts';

const NAMESPACES = ["import type * as T from './types.js';", "import * as D from './data.js';"];

describe('pruneUnusedImports on a namespace import', () => {
	it('drops one the body names only as a property key or inside a string', () => {
		expect(pruneUnusedImports([...NAMESPACES, "const escapes = { T: 't', D: 'D' };"], ['T', 'D'])).toEqual(["const escapes = { T: 't', D: 'D' };"]);
	});

	it('keeps one the body reads a member of, or takes the type of', () => {
		const body = ['let node: T.Program;', 'const made = shown<typeof D>();'];

		expect(pruneUnusedImports([...NAMESPACES, ...body], ['T', 'D'])).toEqual([...NAMESPACES, ...body]);
	});

	it('leaves a namespace it was not asked about', () => {
		expect(pruneUnusedImports([...NAMESPACES, 'const none = 0;'], [])).toEqual([...NAMESPACES, 'const none = 0;']);
	});
});
