import { describe, expect, it } from 'vitest';
import rust from '../src/index.ts';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';

const rs = await sharedEngine(() => createEngine(rust));
const enumOwnId = rust.kinds.BooleanLiteral as never;
const memberIds = [rust.kinds.TrueKeyword, rust.kinds.FalseKeyword] as const;

describe("an enum's own kind id, which no built node carries", () => {
	it('is never lifted into a closure parameter that renders as an unknown kind', () => {
		expect(() => rs.build.closureParameters(enumOwnId).$render()).not.toThrow(/unknown kind id/);
	});

	it('is never placed in a let value that renders as an unknown kind', () => {
		expect(() => rs.build.letDeclaration({ name: 'x', value: enumOwnId } as never).$render()).not.toThrow(/unknown kind id/);
	});

	it("leaves the enum's members as the tokens they name", () => {
		expect(memberIds.map((id) => rs.build.closureParameters(id as never).$render())).toEqual(['|true|', '|false|']);
		expect(rs.build.letDeclaration({ name: 'x', value: rust.kinds.TrueKeyword } as never).$render()).toBe('let x = true;');
	});
});
