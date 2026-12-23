import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import rust from '../src/index.ts';

describe.each(['object', 'arena'] as const)('values a slot refuses on entry, %s storage', async (nodeStorage) => {
	const rs = await sharedEngine(() => createEngine(rust, { nodeStorage }));

	it('refuses an enum member given by its text, and builds no identifier from it', () => {
		expect(() => rs.build.nonSpecialToken({ content: 'true' as never })).toThrow("NonSpecialToken.content: 'true' is an enum member, given by its kind id");
		expect(() => rs.build.nonSpecialToken({ content: '+' as never })).toThrow("NonSpecialToken.content: '+' is an enum member, given by its kind id");
	});

	it('still takes a text the slot type takes', () => {
		expect(rs.render(rs.build.nonSpecialToken({ content: 'bool' })).toString()).toBe('bool');
		expect(rs.render(rs.build.nonSpecialToken({ content: 'foo' })).toString()).toBe('foo');
	});

	it("refuses an enum's own kind id where the slot holds its members", () => {
		expect(() => rs.build.closureParameters(rs.kinds.BooleanLiteral as never)).toThrow(`ClosureParameters.parameters: kind id ${rs.kinds.BooleanLiteral} is the enum itself, not one of its members`);
	});

	it("refuses an enum's own kind id in a slot holding nothing but the enum", () => {
		expect(() => rs.build.tokenBindingPattern({ name: '$x' as never, fragment: rs.kinds.FragmentSpecifier as never })).toThrow(`TokenBindingPattern.fragment: kind id ${rs.kinds.FragmentSpecifier} is the enum itself, not one of its members`);
		expect(rs.render(rs.build.tokenBindingPattern({ name: '$x' as never, fragment: rs.kinds.ExprKeyword })).toString()).toBe('$x:expr');
	});

	it("refuses a keyword's other kind id instead of reading it as a number", () => {
		expect(() => rs.build.qualifiedIdentifier({ qualifier: rs.kinds.Self, name: 'Y' })).toThrow(`QualifiedIdentifier.qualifier: kind id ${rs.kinds.Self} is not the id this slot holds for 'self'`);
		expect(rs.render(rs.build.qualifiedIdentifier({ qualifier: rs.kinds.SelfModule, name: 'Y' })).toString()).toBe('self::Y');
	});
});
