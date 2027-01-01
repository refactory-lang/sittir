import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';

const py = await sharedEngine(() => createEngine(python, { api: 'portable' }));
const direct = await sharedEngine(() => createEngine(python, { api: 'strict' }));
const rebuilt = (source: string): string => py.render(py.build.file(py.parse(source))).toString();

describe('an import may be lazy', () => {
	it.each([
		['lazy import json\n', { $path: 'statement.import', $modifiers: ['lazy'], names: [{ $path: 'identifier.qualified', name: 'json' }] }],
		['lazy from json import dumps\n', { $path: 'statement.import.from', $modifiers: ['lazy'], module: { name: 'json' } }]
	])('%s', (source, statement) => {
		expect(py.parse(source).statements).toMatchObject([statement]);
		expect(rebuilt(source)).toBe(source);
	});

	it.each(['import json\n', 'from json import dumps\n'])('%s has no such modifier', (source) => {
		expect(py.parse(source).statements![0]!).not.toHaveProperty('$modifiers');
		expect(rebuilt(source)).toBe(source);
	});
});

describe('`lazy` stays a name everywhere else', () => {
	it.each([
		'lazy = 1\n',
		'lazy(x)\n',
		'lazy.x = 2\n',
		'lazy, b = 1, 2\n',
		'lazy: int = 1\n',
		'lazy\n',
		'def lazy(lazy=1): return lazy\n',
		'class lazy: pass\n',
		'f(lazy=2)\n',
		'import lazy\n',
		'from lazy import lazy\n',
		'for lazy in lazy: pass\n'
	])('%s', (source) => {
		expect(direct.parse(source, { errors: 'throw' }).$render().toString()).toBe(source);
	});
});
