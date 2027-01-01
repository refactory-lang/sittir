import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import rust from '../src/index.ts';

const rs = await sharedEngine(() => createEngine(rust));

describe("a match arm's attributes", () => {
	const arm = { pattern: 'y', body: 'z' } as const;

	it('take a name as an outer attribute, as a text and as a node', () => {
		const built = rs.build.lastMatchArm({ attributes: [rs.build.attribute({ path: 'x' })], ...arm }).$render();
		expect(built).toBe('#[x] y => z');
		expect(rs.build.lastMatchArm({ attributes: ['x'], ...arm }).$render()).toBe(built);
		expect(rs.build.lastMatchArm({ attributes: 'x', ...arm }).$render()).toBe(built);
		expect(rs.build.lastMatchArm({ attributes: [rs.build.identifier('x')], ...arm }).$render()).toBe(built);
		const path = rs.build.qualifiedIdentifier({ qualifier: 'a', name: 'b' });
		expect(rs.build.lastMatchArm({ attributes: [path], ...arm }).$render()).toBe('#[a::b] y => z');
		expect(rs.build.matchArm.block({ attributes: ['x'], pattern: 'y', body: rs.build.block({}) }).$render()).toBe('#[x] y => {}');
	});

	it('keep an inner attribute that is given as its node', () => {
		expect(rs.build.lastMatchArm({ attributes: [rs.build.innerAttributeItem('x'), 'y'], ...arm }).$render()).toBe('#![x]\n#[y] y => z');
	});

	it('refuse a text that is no name', () => {
		// @ts-expect-error a number names no attribute
		expect(() => rs.build.lastMatchArm({ attributes: [1], ...arm })).toThrow('LastMatchArm.attributes');
		expect(() => rs.build.lastMatchArm({ attributes: ['1'], ...arm })).toThrow('LastMatchArm.attributes');
	});
});
