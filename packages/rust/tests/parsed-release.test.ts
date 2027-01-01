import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import rust from '../src/index.ts';

const items = (root: any): any[] => root.statements();
const chunks = (rs: any): number => rs.diagnostics.arenaMemory().chunks;

describe.each(['arena', 'object'] as const)('a parsed root released, %s storage', (nodeStorage) => {
	it('leaves a built node naming one of its items rendering, the source included', async () => {
		using rs: any = await createEngine(rust, { nodeStorage });
		const root: any = rs.parse('fn a() { x; }\nfn b() {}\n');
		const kept: any = root.$with.statements(items(root)[0]);
		rs.release(root);
		expect(String(kept.$render())).toBe('fn a() { x; }\n');
	});

	it('leaves a built node naming one of its leaves rendering', async () => {
		using rs: any = await createEngine(rust, { nodeStorage });
		const root: any = rs.parse('fn a() {}\nfn b() {}\n');
		const [first, second] = items(root);
		const kept: any = first.$with.name(second.name());
		rs.release(root);
		expect(String(kept.$render())).toBe('fn b() {}');
	});

	it('leaves the parsed root rendering and releasable once an edit of it is released', async () => {
		using rs: any = await createEngine(rust, { nodeStorage });
		const root: any = rs.parse('fn a() {}\n');
		const edited: any = root.$with.statements(...items(root));
		expect(String(edited.$render())).toBe('fn a() {}\n');
		rs.release(edited);
		expect(String(root.$render())).toBe('fn a() {}\n');
		expect(items(root)).toHaveLength(1);
		expect(() => rs.release(root)).not.toThrow();
	});

	it('leaves a built original rendering and releasable once an edit of it is released', async () => {
		using rs: any = await createEngine(rust, { nodeStorage });
		const b = rs.build;
		const built: any = b.block({ statements: [b.expressionStatement(b.identifier('x'))] });
		const before = String(built.$render());
		expect(before).toContain('x;');
		const edited: any = built.$with.statements(b.expressionStatement(b.identifier('y')));
		expect(String(edited.$render())).toBe(before.replace('x;', 'y;'));
		rs.release(edited);
		expect(String(built.$render())).toBe(before);
		expect(() => rs.release(built)).not.toThrow();
	});

	it('leaves a built node naming an item whose ancestors lie in other chunks rendering, after those chunks are reused', async () => {
		using rs: any = await createEngine(rust, { nodeStorage });
		const functions = (prefix: string) => Array.from({ length: 2000 }, (_, n) => `fn ${prefix}${n}(a: u8) -> u8 { a + ${n} }\n`).join('');
		const root: any = rs.parse(functions('f'));
		const kept: any = rs.build.sourceFile({ statements: [items(root).at(-1)] });
		const rendered = 'fn f1999(a: u8) -> u8 { a + 1999 }\n';
		expect(String(kept.$render())).toBe(rendered);
		rs.release(root);
		expect(String(kept.$render())).toBe(rendered);
		const other: any = rs.parse(functions('g'));
		expect(String(kept.$render())).toBe(rendered);
		rs.release(other);
		rs.release(kept);
	});

	it.each([['the first', 0], ['the second', 1]] as const)('leaves a parsed list two changed copies name to the other, when %s goes first', async (_, gone) => {
		using rs: any = await createEngine(rust, { nodeStorage });
		const source = 'fn a(x: u8 /* x */, y: u8,) { x; }\n';
		const root: any = rs.parse(source);
		const copies = ['b', 'c'].map((name) => items(root)[0].$with.name(rs.build.identifier(name)));
		rs.release(root);
		rs.release(copies[gone]);
		rs.release(rs.parse(source.replaceAll('u8', 'i64')));
		expect(String(copies[1 - gone]!.$render())).toBe(`fn ${'cb'[gone]}(x: u8 /* x */, y: u8,) { x; }`);
		expect(() => rs.release(copies[1 - gone])).not.toThrow();
	});

	it('does nothing when released a second time', async () => {
		using rs: any = await createEngine(rust, { nodeStorage });
		const root: any = rs.parse('fn a() {}\n');
		rs.release(root);
		expect(() => rs.release(root)).not.toThrow();
	});
});

describe('a parsed root released, arena storage', () => {
	it('frees every chunk its parse took', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const source = 'fn a() { x; }\n// c\nfn b() {}\n';
		rs.release(rs.parse(source));
		const before = chunks(rs);
		const root: any = rs.parse(source);
		expect(chunks(rs)).toBeGreaterThan(before);
		rs.release(root);
		expect(chunks(rs)).toBe(before);
	});

	it('frees the chunks a built node keeps once that node is released', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const opened: any = rs.parse('fn w() {}\n');
		const opening: any = opened.$with.statements(items(opened)[0]);
		rs.release(opening);
		rs.release(opened);
		const before = chunks(rs);
		const root: any = rs.parse('fn a() { x; }\nfn b() {}\n');
		const kept: any = root.$with.statements(items(root)[0]);
		rs.release(root);
		expect(chunks(rs)).toBeGreaterThan(before);
		rs.release(kept);
		expect(chunks(rs)).toBe(before);
	});

	it.each([['the first', 0], ['the second', 1]] as const)('frees the chunks two changed copies keep by one parsed list once both are released, when %s goes first', async (_, gone) => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const run = (source: string): readonly [number, number, number] => {
			const root: any = rs.parse(source);
			const copies = ['b', 'c'].map((name) => items(root)[0].$with.name(rs.build.identifier(name)));
			rs.release(root);
			const both = chunks(rs);
			rs.release(copies[gone]);
			const one = chunks(rs);
			rs.release(copies[1 - gone]);
			return [both, one, chunks(rs)];
		};
		const parameters = Array.from({ length: 4000 }, (_, n) => `x${n}: u8`).join(', ');
		const [, , before] = run(`fn a(${parameters}) {}\n`);
		const [both, one, none] = run(`fn a(${parameters}) {}\n`);
		expect(one).toBeGreaterThan(before);
		expect(one).toBeLessThanOrEqual(both);
		expect(none).toBe(before);
	});

	it('leaves a source parsed after it reading as itself, and its own views refused', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const first: any = rs.parse('fn a() { x; }\nfn b() {}\n');
		const [stale] = items(first);
		rs.release(first);
		const second: any = rs.parse('fn c() { y; }\nfn d() {}\n');
		expect(String(rs.render(second))).toBe('fn c() { y; }\nfn d() {}\n');
		expect(items(second).map((item: any) => String(item.$render()))).toEqual(['fn c() { y; }', 'fn d() {}']);
		expect(() => String(stale.$render())).toThrow(/released/);
	});

	it('leaves a view of one of its items answering as a released node does', async () => {
		using rs: any = await createEngine(rust, { nodeStorage: 'arena' });
		const root: any = rs.parse('fn a() { x; }\nfn b() {}\n');
		const [first] = items(root);
		rs.release(root);
		expect(() => String(first.$render())).toThrow(/released/);
	});
});
