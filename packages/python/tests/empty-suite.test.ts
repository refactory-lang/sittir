import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import python from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(python, { nodeStorage })) })));

describe.each(engines)('a body without statements has nothing to give or read ($nodeStorage storage)', ({ engine }) => {
	const { build, is } = engine;
	const emptyIn = (source: string) => {
		const [found] = engine.parse(source).$query().$descendants.filter(is.suiteEmpty);
		if (found === undefined) throw new Error(`no empty suite in ${JSON.stringify(source)}`);
		return found;
	};

	it.each(['while a:\n', 'while a:\n\n', 'while a:', 'while a:  # c\nb\n', 'def a(b, c):\n', 'def f():\n\n\nb = 2\n', 'if a:\nelse:\n', 'if a:\n    while b:\nc\n'])('reads no line break off %j, and writes the source back', (source) => {
		const suite = emptyIn(source);
		expect('newline' in suite).toBe(false);
		expect(Object.keys(suite.$with)).toEqual([]);
		expect(String(engine.render(engine.parse(source)))).toBe(source);
	});

	it('is built from nothing, and ends its line', () => {
		expect(String(build.functionDefinition({ name: 'a', parameters: [], body: build.suiteEmpty() }))).toBe('def a():\n');
		const loop = build.whileStatement({ condition: 'x', body: build.suiteEmpty() });
		expect(String(build.module(loop, loop))).toBe('while x:\nwhile x:\n');
	});

	it('ends its line when a parsed one goes into a built statement', () => {
		const loop = build.whileStatement({ condition: 'p', body: emptyIn('while a:\nb\n') });
		expect(String(build.module(loop, loop))).toBe('while p:\nwhile p:\n');
	});
});
