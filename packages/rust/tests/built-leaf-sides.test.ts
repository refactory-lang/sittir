// A built leaf holds no storage: its holder's cell holds it, and its sides are
// written through the leaf read from that holder, at that site. Each case
// renders as it does on object construction.
import { describe, expect, it } from 'vitest';
import { arenaRefOf } from '../../common/src/built-ref.ts';
import rust from '../src/index.ts';
import { constructions, expectGiven, objects, records, type Engine } from './constructions.mts';
import { writtenChunksOf } from '../../common/src/built-arena.ts';

const comment = (rs: Engine, text: string) => rs.build.blockComment(rs.build.blockCommentRegular(` ${text} `));

const foreign = (await rust.createEngine()) as Engine;

function named(rs: Engine, name: string) {
	const b = rs.build;
	return b.functionItem({ name: b.identifier(name), parameters: b.parameters(), body: b.block() });
}

function rejectedWrite(rs: Engine): string[] {
	const fn = named(rs, 'x');
	const lead = (by: Engine, text: string) =>
		fn.name().$update((draft) => {
			draft.$trivia.with({ leading: [comment(by, text)] });
		});
	lead(rs, 'ok');
	expect(() => lead(foreign, 'foreign')).toThrow();
	return [rs.render(fn.name()).toString(), rs.render(fn).toString()];
}

function parsedLeafRender(rs: Engine): string {
	const parsed = rs.parse('fn f() { a; }\n');
	const leaf = () => {
		const fn = parsed.statements()[0];
		if (fn === undefined || !rs.is.functionItem(fn)) throw new Error('expected a function');
		const statement = fn.body().statements()[0];
		if (statement === undefined || !rs.is.expressionStatement(statement)) throw new Error('expected an expression statement');
		return statement.content() as unknown as ReturnType<ReturnType<typeof named>['name']>;
	};
	leaf().$update((draft) => {
		draft.$trivia.with({ leading: [comment(rs, 'row')] });
	});
	return rs.render(rs.build.expressionStatement(leaf() as never)).toString();
}

function writtenAfterWith(rs: Engine): string {
	const fn = rs.parse('fn f() {}\n').statements()[0];
	if (fn === undefined || !rs.is.functionItem(fn)) throw new Error('expected a function');
	const edited = fn.$with.name(rs.build.identifier('g'));
	edited.name().$update((draft) => {
		draft.$trivia.with({ leading: [comment(rs, 'after')] });
	});
	return rs.render(edited).toString();
}

describe('a built leaf holds no storage', () => {
	it('writes no record until it is placed, and its holder reads back a leaf of its kind and text', () => {
		const b = records.build;
		const arena = arenaRefOf(named(records, 'anchor'))!.arena;
		const written = () => writtenChunksOf(arena).words.reduce((words, chunk) => words + chunk.length, 0);
		const before = written();
		const name = b.identifier('f');
		expect(written()).toBe(before);
		expect(arenaRefOf(name)).toBeUndefined();
		const fn = b.functionItem({ name, parameters: b.parameters(), body: b.block() });
		expectGiven(fn.name(), name);
	});

	it("renders a side written through the leaf a parsed node's $with placed", () => {
		expect(writtenAfterWith(objects)).toBe('fn /* after */ g() {}');
		for (const [name, rs] of constructions) expect([name, writtenAfterWith(rs)]).toEqual([name, writtenAfterWith(objects)]);
	});

	it('refuses a side naming another engine record, and keeps the sides it had, alone and in its holder', () => {
		const expected = rejectedWrite(objects);
		expect(expected).toEqual(['/* ok */ x', 'fn /* ok */ x() {}']);
		for (const [name, rs] of constructions) expect([name, rejectedWrite(rs)]).toEqual([name, expected]);
	});

	it("renders a parsed leaf a built record holds with its row's sides", () => {
		const expected = parsedLeafRender(objects);
		expect(expected).toContain('/* row */');
		for (const [name, rs] of constructions) expect([name, parsedLeafRender(rs)]).toEqual([name, expected]);
	});
});
