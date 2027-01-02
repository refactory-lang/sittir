import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import typescript from '../src/index.ts';

type Structure = { readonly $path: string } & Readonly<Record<string, unknown>>;

const level: Structure = { $path: 'declaration.parameter.private', name: 'a' };
const flagged = (...$modifiers: readonly string[]): Structure => ({ $path: 'declaration.parameter', name: 'a', $modifiers });
const constructorOf = (parameter: Structure, path = 'declaration.member.constructor'): Structure => ({ $path: path, parameters: [parameter], statements: [] });

const ELSEWHERE: readonly (readonly [slot: string, holder: (parameter: Structure) => Structure])[] = [
	['declaration.function.parameters', (parameter) => ({ $path: 'declaration.function', name: 'f', parameters: [parameter], statements: [] })],
	['expression.lambda.parameters', (parameter) => ({ $path: 'expression.lambda', parameters: [parameter], body: 'a' })],
	['declaration.member.method.parameters', (parameter) => ({ $path: 'declaration.member.method', name: 'm', parameters: [parameter], statements: [] })],
	['declaration.member.constructor.signature.parameters', (parameter) => ({ $path: 'declaration.member.constructor.signature', parameters: [parameter] })],
	['declaration.member.accessor.setter.parameter', (parameter) => ({ $path: 'declaration.member.accessor.setter', name: 'x', parameter, statements: [] })]
];

describe.each(['object', 'arena'] as const)('a parameter that declares a field, in %s storage', async (nodeStorage) => {
	const engine = await sharedEngine(() => createEngine(typescript, { api: 'strict', nodeStorage }));
	const runtime = await portableOn(engine);
	const built = (structure: Structure): string => String(runtime.engine.render(runtime.build(structure as never) as never));

	it('is built in a constructor with a body, whatever level the constructor has', () => {
		expect(built(constructorOf(level))).toBe('constructor(private a) {}');
		expect(built(constructorOf({ ...level, $modifiers: ['readonly'] }, 'declaration.member.constructor.private'))).toBe('private constructor(private readonly a) {}');
		expect(built(constructorOf(flagged('readonly')))).toBe('constructor(readonly a) {}');
		expect(built(constructorOf(flagged('override', 'optional')))).toBe('constructor(override a?) {}');
	});

	it.each(ELSEWHERE)('is refused in %s, and the error says where it stands', (slot, holder) => {
		expect(() => built(holder(level))).toThrow(`${slot} takes no declaration.parameter.private: only declaration.member.constructor takes it`);
		for (const modifier of ['readonly', 'override']) expect(() => built(holder(flagged(modifier))), modifier).toThrow(`declaration.parameter builds no modifier ${modifier}: only declaration.member.constructor takes it`);
	});

	it('names the constructor for a level written by its short path too', () => {
		const [slot, functionOf] = ELSEWHERE[0]!;
		expect(() => built(functionOf({ $path: 'private', name: 'a' }))).toThrow(`${slot} takes no private: only declaration.member.constructor takes it`);
		expect(built(constructorOf({ $path: 'private', name: 'a' }))).toBe('constructor(private a) {}');
	});

	it('leaves a modifier that stands everywhere as it is, and says nothing of a place for one the path never takes', () => {
		const [, functionOf] = ELSEWHERE[0]!;
		for (const holder of [functionOf, constructorOf]) expect(() => built(holder(flagged('private')))).toThrow(/declaration\.parameter builds no modifier private$/);
		expect(built(functionOf(flagged('optional')))).toBe('function f(a?) {}');
		expect(() => built(functionOf(flagged('static')))).toThrow(/declaration\.parameter builds no modifier static$/);
	});
});
