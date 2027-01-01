import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import java from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(java, { api: 'portable', nodeStorage })) })));

const inClass = (...members: readonly string[]): string => `class C {\n${members.map((member) => `    ${member}\n`).join('')}}\n`;

describe.each(engines)('a file built from its portable read is spaced as Java is written ($nodeStorage storage)', ({ engine }) => {
	it.each([
		['the package clause stands on a line of its own', 'package a.b;\nimport c.D;\nclass B {}\n'],
		['so it does before a class', 'package a.b;\nclass B {}\n'],
		['a package clause alone ends its line once', 'package a.b;\n'],
		['the brackets of an array type follow its element', inClass('int[] a;', 'String[][] b;', 'java.util.List<String>[] c;')],
		['the brackets after a name follow it', inClass('int a[];', 'int b[][];')],
		['a method’s brackets follow its parameters', inClass('int f()[] {}')],
		['an annotation keeps its space from what stands before it', inClass('int @A[] a;', 'int @A[] @B[] b;', 'int c @A[] @B[];')],
		['a parenthesis after `?` and `:` keeps its space', inClass('int a = b ? (c) : (d);', 'int e = f ? (int) g : (h).i;')],
		['the brackets of a new array follow its element', inClass('Object o = new int[3][];', 'Object p = new int @A[3] @B[];')]
	])('%s', (_, source) => {
		expect(String(engine.render(engine.build.file(engine.parse(source))))).toBe(source);
	});
});
