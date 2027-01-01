import { describe, expect, it } from 'vitest';
import { sharedEngine } from '@semmetree/common/testing';
import { createEngine } from '@semmetree/common';
import { languageByName } from '../src/languages.ts';

const rust = await sharedEngine(async () => createEngine(await languageByName('rust')));
const python = await sharedEngine(async () => createEngine(await languageByName('python')));

const rustParameters = () => {
	const fn = rust.parse('fn process(input: &str, b: u8) {}\n').statements()[0]!;
	if (!rust.is.functionItem(fn)) throw new Error('expected a function item');
	const list = fn.parameters();
	if (list === undefined || !('$type' in list) || !rust.is.parametersElements(list)) throw new Error('not an ordinary list');
	return list.items();
};

describe('a loose builder takes every argument its strict builder takes', () => {
	it('rust: parameters spreads its elements into the list it wraps', () => {
		const [a, b] = rustParameters();
		expect(rust.render(rust.build.parameters(rust.build.parametersElements(a!, b!))).toString()).toBe('(input: &str, b: u8)');
	});

	it('rust: a built element mixes with parsed ones', () => {
		const [a] = rustParameters();
		const built = rust.build.parameter({ name: 'verbose', type: rust.kinds.BoolKeyword });
		expect(rust.render(rust.build.parameters(rust.build.parametersElements(a!, built))).toString()).toBe('(input: &str, verbose: bool)');
	});

	it('python: parameters spreads its elements into the list it wraps', () => {
		const fn = python.parse('def f(a, b):\n    pass\n').statements()[0]!;
		if (!python.is.functionDefinition(fn)) throw new Error('expected a function definition');
		const [a, b] = fn.parameters();
		expect(python.render(python.build.parameters(a!, b!)).toString()).toBe('(a, b)');
	});

	it('rust: an untagged bag mixed with parsed elements throws what the bag alone throws', () => {
		const [a] = rustParameters();
		const bag = { name: 'verbose', type: 'bool' };
		const alone = (() => {
			try {
				rust.build.parametersElements(bag as never);
			} catch (error) {
				return (error as Error).message;
			}
			return undefined;
		})();
		expect(alone).toBeDefined();
		// @ts-expect-error a config beside other elements needs its kind
		expect(() => rust.build.parametersElements(a!, bag)).toThrow(alone!);
	});

	it('rust: a kind-tagged bag mixed with parsed elements builds its element', () => {
		const [a, b] = rustParameters();
		const tagged = { $type: rust.kinds.Parameter, name: 'verbose', type: rust.kinds.BoolKeyword } as const;
		const built = rust.build.parameters(rust.build.parametersElements(a!, b!, tagged));
		expect(rust.render(built).toString()).toBe('(input: &str, b: u8, verbose: bool)');
	});
});

describe('a routed builder builds from its full arguments', () => {
	it('rust: an overlay-wrapped builder', () => {
		const x = rust.build.identifier('x');
		expect(rust.render(rust.build.expressionStatement(x)).toString()).toBe('x;');
	});

	it('rust: a nested sub-factory route', () => {
		const x = rust.build.identifier('x');
		expect(rust.render(rust.build.expressionStatement.terminated(x)).toString()).toBe('x;');
	});

	it('rust: a flattened-variant route', () => {
		expect(rust.render(rust.build.charLiteral.plain('a')).toString()).toBe("'a'");
	});
});
