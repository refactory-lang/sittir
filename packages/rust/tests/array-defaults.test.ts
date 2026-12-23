import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import rust from '../src/index.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(STORAGES.map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => createEngine(rust, { nodeStorage })) })));

describe.each(engines)('an array where a use clause goes ($nodeStorage storage)', ({ engine }) => {
	const { build, kinds } = engine;

	it('is the use list of its items', () => {
		for (const given of [[], ['a'], ['a', 'b']]) {
			const use = build.useDeclaration({ argument: given });
			expect(use.argument()).toMatchObject({ $type: kinds.UseList });
			expect(String(use)).toBe(`use {${given.join(', ')}};`);
		}
	});

	it('is a nested list inside a use list', () => {
		expect(String(build.useDeclaration({ argument: ['a', ['b', 'c']] }))).toBe('use {a, {b, c}};');
		expect(String(build.useDeclaration({ argument: [['b', 'c']] }))).toBe('use {{b, c}};');
	});

	it('leaves text the path it is', () => {
		expect(String(build.useDeclaration({ argument: 'a' }))).toBe('use a;');
	});
});

describe.each(engines)("an array where a macro's arguments go ($nodeStorage storage)", ({ engine }) => {
	const { build, kinds } = engine;

	it('is the parenthesized token tree of its tokens', () => {
		const tokens = [build.identifier('a'), build.identifier('b')];
		const macro = build.macroInvocation({ function: 'm', arguments: tokens as never });
		expect(macro.arguments().$type).toBe(kinds.DelimTokenTreeParen);
		expect(String(macro)).toBe(String(build.macroInvocation({ function: 'm', arguments: build.delimTokenTreeParen(...tokens) })));
	});

	it('keeps a token tree in it nested, as a node and as a config', () => {
		const inner = { $type: kinds.DelimTokenTreeParen, delimTokens: [build.identifier('x')] } as const;
		for (const given of [[inner], [build.delimTokenTreeParen(inner)]]) {
			expect(String(build.macroInvocation({ function: 'm', arguments: given as never }))).toBe('m!((x))');
		}
	});
});
