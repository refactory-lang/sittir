import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import typescript from '../src/index.ts';

type Read = { readonly $path: string; readonly [member: string]: unknown };

const runtime = await portableOn(await sharedEngine(() => createEngine(typescript, { api: 'strict' })));
const render = (node: unknown): string => String(runtime.engine.render(node as never));
const firstOf = (source: string): Read => ((runtime.read(runtime.engine.parse(source)) as Read).statements as readonly Read[])[0]!;
const roundTrip = (source: string): string => render(runtime.build(runtime.read(runtime.engine.parse(source)) as never));
const condition = { $path: 'expression.parenthesized', expression: 'x' };
const block = (statements: readonly unknown[] = []) => ({ $path: 'statement.block', statements });
const labeledWhile = { $path: 'statement.loop.while', label: 'a', condition, statements: [] };

describe('a label belongs to the loop or block it names', () => {
	it.each([
		['a: for (;;) {}', 'statement.loop.counted'],
		['a: for (x of y) {}', 'statement.loop.for_each'],
		['a: while (x) {}', 'statement.loop.while'],
		['a: do {} while (x);', 'statement.loop.do_while'],
		['a: {}', 'statement.block']
	] as const)('reads %s as %s with its label', (source, path) => {
		expect(firstOf(source)).toMatchObject({ $path: path, label: 'a' });
	});

	it('reads a label around any other statement as statement.labeled, the outer of two labels included', () => {
		expect(firstOf('a: x++;')).toMatchObject({ $path: 'statement.labeled', label: 'a', body: { $path: 'expression.update.increment' } });
		expect(firstOf('a: if (x) {}')).toMatchObject({ $path: 'statement.labeled', label: 'a', body: { $path: 'statement.if' } });
		expect(firstOf('a: b: for (;;) {}')).toMatchObject({ $path: 'statement.labeled', label: 'a', body: { $path: 'statement.loop.counted', label: 'b' } });
	});

	it.each(['a: for (;;) {}', 'a: for (x of y) {}', 'a: while (x) {}', 'a: do {} while (x);', 'a: {}', 'a: x++;', 'a: b: for (;;) {}', 'a: if (x) {}'])(
		'rebuilds %s as written',
		(source) => {
			expect(roundTrip(source)).toBe(`${source}\n`);
		}
	);

	it('builds a labeled loop wherever a statement is seated', () => {
		expect(render(runtime.build({ $path: 'file', statements: [{ ...labeledWhile, statements: [{ $path: 'statement.break', label: 'a' }] }] } as never))).toBe(
			'a: while (x) {\n  break a;\n}\n'
		);
		expect(render(runtime.build({ $path: 'statement.block', statements: [labeledWhile] } as never))).toBe('{\n  a: while (x) {}\n}');
		expect(render(runtime.build({ $path: 'statement.if', condition: { ...condition, expression: 'y' }, statements: [labeledWhile] } as never))).toBe(
			'if (y) {\n  a: while (x) {}\n}'
		);
		expect(render(runtime.build({ $path: 'file', statements: [{ ...block(), label: 'a' }] } as never))).toBe('a: {}\n');
	});

	it("keeps break's own label, and reads a statement.labeled built over a loop back as the labeled loop", () => {
		expect(render(runtime.build({ $path: 'statement.break', label: 'a' } as never))).toBe('break a;');
		const { label, ...unlabeled } = labeledWhile;
		const built = runtime.build({ $path: 'statement.labeled', label, body: unlabeled } as never);
		expect(render(built)).toBe('a: while (x) {}');
		expect(runtime.read(built as never)).toEqual(labeledWhile);
	});

	it('builds a labeled loop as the root in the statement that labels it, which reads back as the loop', () => {
		const built = runtime.build(labeledWhile as never);
		expect(render(built)).toBe('a: while (x) {}');
		expect(runtime.read(built as never)).toEqual(labeledWhile);
	});
});
