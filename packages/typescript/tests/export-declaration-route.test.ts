import { describe, expect, it } from 'vitest';
import typescript from '../src/index.ts';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';

const ts = await sharedEngine(() => createEngine(typescript));

describe("an export's declaration route", () => {
	const content = { name: 'C', body: [] };

	it('carries class under visible names only', () => {
		expect(Object.keys(ts.build.exportStatement.default)).toEqual(['from', 'declaration']);
		expect('class' in ts.build.exportStatement.default.declaration).toBe(true);
	});

	it('builds what the flat entry and the plain call build', () => {
		const routed = ts.build.exportStatement.default.declaration.class({ content });
		const flat = ts.build.exportStatementDefaultDeclaration.class({ content });
		const plain = ts.build.exportStatementDefaultDeclaration({ content: ts.build.classDeclaration(content) });
		expect([routed.$type, routed.$render()]).toEqual([flat.$type, flat.$render()]);
		expect([routed.$type, routed.$render()]).toEqual([plain.$type, plain.$render()]);
		expect(routed.$render()).toBe('export class C {}');
	});
});
