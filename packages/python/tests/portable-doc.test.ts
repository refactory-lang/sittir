import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import type { NodeStorageOptions } from '@sittir/types';
import python from '../src/index.ts';

type Read = { readonly $path: string; readonly [member: string]: unknown };

const STORAGES: readonly (readonly [string, NodeStorageOptions])[] = [
	['arena storage', {}],
	['object storage', { nodeStorage: 'object' }]
];

const runtimes = new Map(await Promise.all(STORAGES.map(async ([name, storage]) => [name, await portableRuntime(await sharedEngine(() => createEngine(python, { api: 'strict', ...storage })))] as const)));

const doc = { $path: 'literal.string', elements: [{ $path: 'literal.string.text', $value: 'doc' }] };

describe.each(STORAGES)('a docstring is the doc of the function or class its string opens, in %s', (name) => {
	const runtime = runtimes.get(name)!;
	const declared = (source: string): Read => ((runtime.read(runtime.engine.parse(source)) as Read).statements as readonly Read[])[0]!;
	const built = (structure: Read): string => String(runtime.engine.render(runtime.build({ $path: 'file', statements: [structure] } as never) as never));

	it.each([
		['def f():\n    "doc"\n    x\n', 'statements', ['x']],
		['def f():\n    "doc"\n', 'statements', []],
		['class C:\n    "doc"\n    x = 1\n', 'members', [{ $path: 'declaration.variable', name: 'x', value: { $path: 'literal.number.integer', $value: 1 } }]]
	] as const)('%j reads the opening string as doc, leaves it out of %s, and builds back as written', (source, list, rest) => {
		const read = declared(source);
		expect(read.doc).toEqual(doc);
		expect(read[list]).toEqual(rest);
		expect(built(read)).toBe(source);
	});

	it('reads a string that does not open the body as a statement, not a doc', () => {
		const source = 'def f():\n    x\n    "doc"\n';
		const read = declared(source);
		expect(read.doc).toBeUndefined();
		expect(read.statements).toEqual(['x', doc]);
		expect(built(read)).toBe(source);
	});

	it('builds a doc stated beside statements first, then the statements', () => {
		expect(built({ $path: 'declaration.function', name: 'f', parameters: [], doc, statements: ['x', 'y'] })).toBe('def f():\n    "doc"\n    x\n    y\n');
	});
});
