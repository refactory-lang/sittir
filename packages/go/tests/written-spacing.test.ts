import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import go from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(go, { api: 'portable', nodeStorage })) })));

const inFunction = (...statements: readonly string[]): string => `package p\n\nfunc g() {\n${statements.map((statement) => `\t${statement}\n`).join('')}}\n`;

describe.each(engines)('a file built from its portable read is spaced as gofmt writes it ($nodeStorage storage)', ({ engine }) => {
	it.each([
		['the braces of a literal without its type hold its elements tight', inFunction('x := []T{{3}, {A: 1}}', 'y := [][]int{{}, {1, 2}}', 'z := map[string]T{"a": {3}}')],
		['the dots of a spread argument follow it', inFunction('f(xs...)', 'f(a, xs...)')],
		['an array type that counts its elements is written close', inFunction('x := [...]int{1}')],
		['an empty block is written close', inFunction('x := func() {}', 'if a {}', 'for {}')]
	])('%s', (_, source) => {
		expect(String(engine.render(engine.build.file(engine.parse(source))))).toBe(source);
	});
});
