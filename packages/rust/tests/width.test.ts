import { describe, it, expect } from 'vitest';
import rust from '../src/index.ts';
import { Delimiter } from '@sittir/common/utils';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';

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

	it('adds no separator to a one-element tuple type or pattern, which would make it a tuple', () => {
		const tupleType = rs.build.tupleType(rs.build.identifier('S'));
		const tuplePattern = rs.build.tuplePattern(rs.build.identifier('a'));

		expect(rs.render(tupleType, { layout: { width: 1 } }).toString()).toBe('(\n    S\n)');
		expect(rs.render(tuplePattern, { layout: { width: 1 } }).toString()).toBe('(\n    a\n)');
	});

	it('refuses a width that is not a positive column count', () => {
		expect(() => rs.render(call(), { layout: { width: 0 } }).toString()).toThrow(/layout\/width is not a positive column count/);
	});
});
