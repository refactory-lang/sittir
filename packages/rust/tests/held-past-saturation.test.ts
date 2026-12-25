import { createEngine } from '@sittir/common';
import { describe, expect, it } from 'vitest';
import rust from '../src/index.ts';

const HOLDERS = 300;

/** An edited function: its record names the copy it was edited from, and so does that of every edit made of it. */
const edited = (rs: any): any => rs.parse('fn z() {}\n').statements()[0].$with.name(rs.build.identifier('g'));
const editsOf = (rs: any, from: any): any[] => Array.from({ length: HOLDERS }, (_, n) => from.$with.name(rs.build.identifier(`f${n}`)));

describe('a parsed record held past its count byte, in arena storage', () => {
	it('outlives every holder but the last, and goes with the last', async () => {
		using engine = await createEngine(rust, { nodeStorage: 'arena' });
		const rs = engine as any;
		const live = (): number => rs.diagnostics.arenaMemory().live;
		const leaves = (): number => {
			const before = live();
			const first = edited(rs);
			const roots = [first, ...editsOf(rs, first)];
			for (const root of roots.slice(0, -1)) root[Symbol.dispose]();
			expect(String(rs.render(roots.at(-1)))).toBe(`fn f${HOLDERS - 1}() {}`);
			roots.at(-1)[Symbol.dispose]();
			return live() - before;
		};
		leaves();
		expect(leaves()).toBe(0);
	});

	it('renders while the counts past its byte are still in JavaScript', async () => {
		using engine = await createEngine(rust, { nodeStorage: 'arena' });
		const rs = engine as any;
		const root = rs.build.sourceFile({ statements: editsOf(rs, edited(rs)) });
		expect(String(rs.render(root))).toBe(Array.from({ length: HOLDERS }, (_, n) => `fn f${n}() {}\n`).join('\n'));
		root[Symbol.dispose]();
	});
});
