import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import rust from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(rust, { nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(rust, { nodeStorage: 'object' }))
};

describe.each(Object.keys(engines) as (keyof typeof engines)[])('a macro_rules token repetition built from nothing (%s storage)', (storage) => {
	const engine = engines[storage];
	const { build } = engine;
	const rendered = (node: object): string => engine.render(node as never).toString();

	it('holds a semicolon to the token before it, and its operator to the closing paren', () => {
		expect(rendered(build.tokenRepetition({ tokens: [build.metavariable('x'), engine.kinds.Semi], kleene: '*' }))).toBe('$($x;)*');
	});

	it('spaces two tokens that are words', () => {
		expect(rendered(build.tokenRepetition({ tokens: [build.metavariable('a'), build.metavariable('b')], kleene: '+' }))).toBe('$($a $b)+');
	});

	it('holds a pattern repetition operator to the closing paren', () => {
		expect(rendered(build.tokenRepetitionPattern({ tokens: [build.tokenBindingPattern({ name: build.metavariable('y'), fragment: rust.kinds.ExprKeyword })], kleene: '*' }))).toBe('$($y:expr)*');
	});

	it('spaces two bindings of a pattern repetition', () => {
		expect(
			rendered(
				build.tokenRepetitionPattern({
					tokens: [build.tokenBindingPattern({ name: build.metavariable('a'), fragment: rust.kinds.ExprKeyword }), build.tokenBindingPattern({ name: build.metavariable('b'), fragment: rust.kinds.IdentKeyword })],
					kleene: '?'
				})
			)
		).toBe('$($a:expr $b:ident)?');
	});

	it('holds a parenthesized group of a pattern to the token before it, and spaces a bracketed or a braced one', () => {
		const x = build.tokenBindingPattern({ name: build.metavariable('x'), fragment: rust.kinds.IdentKeyword });
		const y = build.tokenBindingPattern({ name: build.metavariable('y'), fragment: rust.kinds.ExprKeyword });
		const after = (group: object): string => rendered(build.tokenRepetitionPattern({ tokens: [x, group as never], kleene: '*' }));
		expect(after(build.tokenTreePattern.paren(y))).toBe('$($x:ident($y:expr))*');
		expect(after(build.tokenTreePattern.bracket(y))).toBe('$($x:ident [$y:expr])*');
		expect(after(build.tokenTreePattern.brace(y))).toBe('$($x:ident {$y:expr})*');
	});
});
