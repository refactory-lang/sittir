import { createEngine } from '@sittir/common';
import { portableOn } from '@sittir/common/testing';
import python from '@sittir/python';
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

const RETURN = { $path: 'statement.return' };
const PY_FUNCTION = { $path: 'declaration.function', name: 'f', parameters: [], statements: [RETURN] };
const PY_METHOD = { $path: 'declaration.member.method', name: 'm', parameters: [], statements: [RETURN] };
const TS_METHOD = { $path: 'declaration.member.method', name: 'm', parameters: [], statements: [] };
const classOf = (method: object) => ({ $path: 'declaration.type.class', name: 'C', members: [method] });

describe.each(['off', 'runtime'] as const)('a build refuses what its path does not hold, with verifyStructure %s', (verifyStructure) => {
	const portable = async (grammar: string) => createEngine(await languageByName(grammar), { api: 'strict', ...(verifyStructure === 'runtime' && { verifyStructure }) });

	it.each([
		['python', 'a modifier no path has', { ...PY_FUNCTION, $modifiers: ['nope'] }, 'declaration.function builds no modifier nope'],
		['python', "another path's modifier", { ...PY_FUNCTION, $modifiers: ['override'] }, 'declaration.function builds no modifier override'],
		['python', 'a misspelled modifier beside a right one', { ...PY_FUNCTION, $modifiers: ['async', 'asynch'] }, 'declaration.function builds no modifier asynch'],
		['python', 'a modifier that is no list', { ...PY_FUNCTION, $modifiers: 'asynch' }, 'declaration.function builds no modifier asynch'],
		['python', "a class member's modifier", classOf({ ...PY_METHOD, $modifiers: ['nope'] }), 'declaration.member.method builds no modifier nope'],
		['typescript', "a class member's modifier", classOf({ ...TS_METHOD, $modifiers: ['asynch'] }), 'declaration.member.method builds no modifier asynch'],
		['rust', 'a modifier no path has', { $path: 'declaration.function', name: 'f', parameters: [], statements: [], $modifiers: ['asynch'] }, 'declaration.function builds no modifier asynch'],
		['python', 'a modifier on a value', { $path: 'literal.number.integer', $value: 1, $modifiers: ['nope'] }, 'literal.number.integer builds no modifier nope'],
		['python', 'a fact no path has', { ...PY_FUNCTION, $at: { nope: { in: 'decorators', index: 0 } } }, 'declaration.function: $at names nope, which it does not set'],
		['python', 'a misspelled key', { ...PY_FUNCTION, $modifers: ['async'] }, 'declaration.function has no slot $modifers']
	])('%s: %s', async (grammar, _named, structure, message) => {
		using engine = await portable(grammar);
		const { build } = await portableOn(engine);
		expect(() => build(structure as never)).toThrow(message);
	});

	it.each([
		['python', "a modifier its holder writes: python's override", classOf({ ...PY_METHOD, $modifiers: ['override'] }), '@override'],
		['python', 'its own modifier', { ...PY_FUNCTION, $modifiers: ['async'] }, 'async def f'],
		['python', 'an empty list', { ...PY_FUNCTION, $modifiers: [] }, 'def f'],
		['typescript', 'its own modifier', classOf({ ...TS_METHOD, $modifiers: ['async'] }), 'async m()']
	])('%s still builds %s', async (grammar, _named, structure, text) => {
		using engine = await portable(grammar);
		const { build } = await portableOn(engine);
		expect((build(structure as never) as { $render(): string }).$render()).toContain(text);
	});

	it.each([
		["another path's", 'statement.return'],
		['a short path', 'function'],
		['no path at all', 'nope']
	])("a path's own build function refuses a $path that isn't its own: %s", async (_named, $path) => {
		using engine = await createEngine(python, { api: 'portable', ...(verifyStructure === 'runtime' && { verifyStructure }) });
		expect(() => engine.build.declaration.function({ ...PY_FUNCTION, $path } as never)).toThrow(`declaration.function takes no ${$path}`);
		expect(engine.build.declaration.function(PY_FUNCTION as never).$render()).toContain('def f');
	});
});
