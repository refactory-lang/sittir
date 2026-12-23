import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import python from '../src/index.ts';

type Loose = Record<string, (...args: unknown[]) => object>;

const engines = await Promise.all(
	(['object', 'arena'] as const)
		.flatMap((nodeStorage) => (['compileTimeOnly', 'runtime'] as const).map((verifyStructure) => ({ nodeStorage, verifyStructure })))
		.map(async (options) => ({ ...options, engine: await sharedEngine(() => createEngine(python, { ...options })) }))
);

const tokens = (node: object): string => String(node).replace(/\s+/g, '');

describe.each(engines)('a config for a rest or a tuple held as a narrower pattern ($nodeStorage storage, $verifyStructure)', ({ engine, verifyStructure }) => {
	const untyped = engine.build as unknown as Loose;
	const { RestPattern, MapRestPattern, UnionPattern } = engine.kinds;
	const body = () => [...engine.parse('for a in y:\n    pass\n').$query().$descendants.ofType(engine.kinds.ForStatement)][0]!.body();

	it('builds the rest a node of it does', () => {
		expect(tokens(engine.build.typedParameter({ name: { $type: RestPattern, pattern: 'args' }, type: 'T' }))).toBe('*args:T');
		expect(tokens(engine.build.typedParameter({ name: { $type: MapRestPattern, pattern: 'kwargs' }, type: 'T' }))).toBe('**kwargs:T');
	});

	it('builds a rest named _ from an identifier', () => {
		const name = engine.build.identifier('_');
		expect(tokens(engine.build.typedParameter({ name: engine.build.restPattern(name), type: 'int' }))).toBe('*_:int');
		expect(tokens(engine.build.typedParameter({ name: engine.build.mapRestPattern(name), type: 'int' }))).toBe('**_:int');
	});

	it('builds a rest as an item of a target tuple', () => {
		const target = engine.build.bareTuplePattern('a', engine.build.restPattern('b'));
		expect(tokens(engine.build.forStatement({ target, iterable: 'y', body: body() }))).toBe('fora,*biny:pass');
	});

	it.runIf(verifyStructure === 'runtime')('is refused where the types refuse it: a rest of _, and a tuple of case patterns', () => {
		expect(() => untyped.typedParameter!({ name: { $type: RestPattern, pattern: '_' }, type: 'T' })).toThrow(/typed_parameter\.name: holds list_splat_pattern, which this rest_pattern is not: its pattern holds underscore/);
		expect(() => untyped.typedParameter!({ name: { $type: MapRestPattern, pattern: '_' }, type: 'T' })).toThrow(/typed_parameter\.name: holds dictionary_splat_pattern, which this map_rest_pattern is not: its pattern holds underscore/);
		const cases = untyped.bareTuplePattern!('a', { $type: UnionPattern, left: '1', right: '2' });
		expect(() => untyped.forStatement!({ target: cases, iterable: 'y', body: body() })).toThrow(/for_statement\.target: holds pattern_list, which this bare_tuple_pattern is not/);
	});
});
