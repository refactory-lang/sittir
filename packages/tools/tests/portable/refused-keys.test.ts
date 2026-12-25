import { createEngine } from '@sittir/common';
import { portableOn } from '@sittir/common/testing';
import { describe, expect, it } from 'vitest';
import { languageByName } from '../../src/languages.ts';

describe('a build refuses a key its path has no slot for', () => {
	it.each([
		['typescript', 'a modifier', 'optionalChain', { $path: 'expression.call', callee: 'f', arguments: [], optionalChain: true }],
		['typescript', 'a modifier', 'abstract', { $path: 'declaration.type.class', name: 'C', members: [], abstract: true }],
		['python', 'a modifier', 'async', { $path: 'declaration.function', name: 'f', parameters: [], statements: [{ $path: 'statement.pass' }], async: true }],
		['python', 'an option', 'marker', { $path: 'literal.number.float.scientific', $value: 100000, marker: 'E' }],
		['typescript', 'an option', 'marker', { $path: 'literal.number.float.scientific', $value: 100000, marker: 'E' }],
		['python', 'an option', 'marker', { $path: 'literal.number.integer.big', $value: 10n, marker: 'l' }],
		['rust', 'any other key', 'colour', { $path: 'expression.call', callee: 'f', arguments: [], colour: 'red' }],
		['typescript', 'any other key', 'colour', { $path: 'expression.call', callee: 'f', arguments: [], colour: 'red' }]
	] as const)('%s: %s, %s', async (grammar, _named, key, structure) => {
		using engine = await createEngine(await languageByName(grammar as string), { api: 'strict' });
		const { build } = await portableOn(engine);
		expect(() => build(structure)).toThrow(`${structure.$path} has no slot ${key}`);
	});
});
