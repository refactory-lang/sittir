import { createEngine } from '@semmetree/common';
import { portableOn } from '@semmetree/common/testing';
import python from '@semmetree/python';
import type { Language, PortableLanguageAPI } from '@semmetree/types';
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
		['python', 'a fact no path has', { ...PY_FUNCTION, $at: { nope: { in: 'attributes', index: 0 } } }, 'declaration.function: $at names nope, which it does not set'],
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

describe.each(['off', 'runtime'] as const)('a slot refuses what it does not take, with verifyStructure %s', (verifyStructure) => {
	const portable = async (grammar: string) => createEngine(await languageByName(grammar), { api: 'strict', ...(verifyStructure === 'runtime' && { verifyStructure }) });

	it.each([
		['typescript', { $path: 'statement.if', condition: { $path: 'statement.throw', expression: 'e' }, statements: [] }, 'statement.if.condition takes no statement.throw'],
		['typescript', { $path: 'statement.import', module: true }, 'statement.import.module takes no boolean'],
		['typescript', { $path: 'statement.import', module: 2n }, 'statement.import.module takes no bigint'],
		['rust', { $path: 'statement.break', label: { $path: 'declaration.module', name: 'm' } }, 'statement.break.label takes no declaration.module'],
		['go', { $path: 'declaration.import.wildcard', module: true }, 'declaration.import.wildcard.module takes no boolean'],
		['typescript', { $path: 'statement.import', module: [] }, 'statement.import.module takes no list'],
		['rust', { $path: 'declaration.function.extern', name: 'f', parameters: [], statements: [], abi: [] }, 'declaration.function.extern.abi takes no list'],
		['rust', { $path: 'declaration.member.method', name: 'walk', receiver: 'a', parameters: [], statements: [] }, 'declaration.member.method.receiver has no route that seats the text "a"'],
		['python', { $path: 'literal.string.interpolated', elements: ['a b'] }, 'literal.string.interpolated.elements has no route that seats the text "a b"']
	])('%s: %o', async (grammar, structure, message) => {
		using engine = await portable(grammar);
		const { build } = await portableOn(engine);
		expect(() => build(structure as never)).toThrow(message);
	});

	it.each([
		['python', 'literal.boolean.false', false, true, 'False'],
		['rust', 'literal.boolean.true', true, false, 'true'],
		['rust', 'identifier.receiver', 'self', 'a', 'self'],
		['typescript', 'identifier.super', 'super', 'a', 'super'],
		['java', 'literal.boolean.true', true, false, 'true'],
		['go', 'literal.boolean.false', false, true, 'false']
	])("%s's %s takes the $value it reads as, %o, and refuses %o", async (grammar, $path, own, other, text) => {
		using engine = await portable(grammar);
		const { build } = await portableOn(engine);
		expect(String(engine.render(build({ $path, $value: own } as never) as never))).toBe(text);
		expect(String(engine.render(build({ $path } as never) as never))).toBe(text);
		expect(() => build({ $path, $value: other } as never)).toThrow(`${$path} takes no $value ${JSON.stringify(other)}`);
	});
});

it.each(['python', 'rust', 'typescript', 'java', 'go'])("%s's true and false read with the $value their build takes", async (grammar) => {
	using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
	const { build, read } = await portableOn(engine);
	for (const $value of [true, false]) {
		const structure = { $path: `literal.boolean.${$value}`, $value };
		expect(read(build(structure as never) as never)).toEqual(structure);
	}
});

describe("a path's own build function given a bare value", () => {
	const functionOf = (build: object, path: string) => path.split('.').reduce<unknown>((at, name) => (at as Record<string, unknown>)[name], build) as (input: unknown) => unknown;
	it.each([
		['python', 'literal.string', 'hello', 'literal.string takes no text "hello"'],
		['typescript', 'statement.return', 1, 'statement.return takes no number'],
		['typescript', 'statement.break', 'outer', 'statement.break takes no text "outer"'],
		['rust', 'literal.boolean.true', false, 'literal.boolean.true takes no boolean'],
		['java', 'type.primitive.boolean', 'int', 'type.primitive.boolean takes no text "int"'],
		['go', 'literal.null', undefined, 'literal.null takes no undefined'],
		['typescript', 'expression.meta', 'a', 'expression.meta takes no text "a"'],
		['python', 'literal.string', [], 'literal.string takes no list']
	])("%s's %s refuses %o", async (grammar, path, bare, message) => {
		using engine = await createEngine((await languageByName(grammar)) as Language<PortableLanguageAPI>, { api: 'portable' });
		expect(() => functionOf(engine.build, path)(bare)).toThrow(message);
	});

	it.each([
		['python', 'identifier', 'x', 'x'],
		['python', 'statement.break', 'break', 'break'],
		['typescript', 'expression.meta', 'import.meta', 'import.meta'],
		['java', 'type.primitive.boolean', 'boolean', 'boolean']
	])("%s's %s takes %o, the text it reads as", async (grammar, path, bare, text) => {
		using engine = await createEngine((await languageByName(grammar)) as Language<PortableLanguageAPI>, { api: 'portable' });
		expect(String(engine.render(functionOf(engine.build, path)(bare) as never))).toBe(text);
	});
});

it.each([
	['typescript', 'literal.string.escape.$value takes no'],
	['python', 'text must be a string'],
	['go', 'text must be a string']
])("%s's escape in a string takes its text, never a number", async (grammar, message) => {
	using engine = await createEngine(await languageByName(grammar), { api: 'strict' });
	const { build } = await portableOn(engine);
	for (const $value of [1, 1n]) expect(() => build({ $path: 'literal.string.escape', $value } as never)).toThrow(message);
});
