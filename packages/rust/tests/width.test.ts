import { describe, it, expect } from 'vitest';
import rust from '../src/index.ts';
import { Delimiter } from '@semmetree/common/utils';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';

const rs = await sharedEngine(() => createEngine(rust));

const call = () => rs.build.callExpression({ function: rs.build.identifier('send'), arguments: rs.build.arguments({ elements: [rs.build.identifier('alpha'), rs.build.identifier('beta')] }) });

describe('a width breaks the lists of a built node that do not fit', () => {
	it('leaves a list flat without a width', () => {
		expect(rs.render(call()).toString()).toBe('send(alpha, beta)');
	});

	it('breaks a list that does not fit its width', () => {
		expect(rs.render(call(), { layout: { width: 12 } }).toString()).toBe('send(\n    alpha,\n    beta,\n)');
	});

	it('leaves the gaps of a list with no separator', () => {
		const file = rs.build.sourceFile({ statements: [rs.build.expressionStatement(rs.build.identifier('x')), rs.build.expressionStatement(rs.build.identifier('y'))] });

		expect(rs.render(file, { layout: { width: 1 } }).toString()).toBe(rs.render(file).toString());
	});

	it('writes no trailing separator on a broken list whose delimiter says none', () => {
		expect(rs.render(call(), { layout: { width: 12 }, argumentsElements: { item: { delimiter: Delimiter.None } } }).toString()).toBe('send(\n    alpha,\n    beta\n)');
	});

	it('keeps the comma of a one-element tuple type or pattern when it breaks, without which it would read as parenthesized', () => {
		const tupleType = rs.build.tupleType(rs.build.identifier('S'));
		const tuplePattern = rs.build.tuplePattern(rs.build.identifier('a'));

		expect(rs.render(tupleType, { layout: { width: 1 } }).toString()).toBe('(\n    S,\n)');
		expect(rs.render(tuplePattern, { layout: { width: 1 } }).toString()).toBe('(\n    a,\n)');
	});

	it('adds no separator to a struct literal or pattern, whose base or rest forbids one', () => {
		const value = rs.build.structExpression({
			type: rs.build.identifier('S'),
			body: rs.build.fieldInitializerList(rs.build.fieldInitializer({ name: rs.build.identifier('a'), value: rs.build.identifier('x') }), rs.build.baseFieldInitializer(rs.build.identifier('b')))
		});
		const pattern = rs.build.structPattern({ type: rs.build.identifier('S'), fields: [rs.build.fieldPatternShorthand({ member: rs.build.identifier('a') }), rs.build.remainingFieldPattern] });

		expect(rs.render(value, { layout: { width: 1 } }).toString()).toMatch(/\.\.b\n\s*\}$/);
		expect(rs.render(pattern, { layout: { width: 1 } }).toString()).toMatch(/\.\.\n\s*\}$/);
	});

	it('adds no separator after a base when a comment already broke the list, without a width', () => {
		const parsed: any = rs.parse('fn f(b: S) -> S {\n    S {\n        a: 1, // why\n        ..b\n    }\n}\n').statements()[0];
		const value = rs.build.structExpression({ type: rs.build.identifier('S'), body: rs.build.fieldInitializerList(...(parsed.body().trailingExpression().body() as never[])) });

		expect(rs.render(value).toString()).toBe('S { a: 1, // why\n..b }');
	});

	it('refuses a width that is not a positive column count', () => {
		expect(() => rs.render(call(), { layout: { width: 0 } }).toString()).toThrow(/layout\/width is not a positive column count/);
	});
});
