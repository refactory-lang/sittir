import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import rust from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(rust, { nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(rust, { nodeStorage: 'object' }))
};
type Engine = (typeof engines)['object'];

const comment = (rs: Engine, text: string) => rs.build.blockComment(rs.build.blockCommentRegular(` ${text} `));
const identifier = <N extends number | { readonly $type: number }>(rs: Engine, node: N) => {
	if (!rs.is.identifier(node)) throw new Error('not an identifier');
	return node;
};

describe.each(Object.entries(engines) as [string, Engine][])('a built leaf, %s storage', (_, rs) => {
	it('a leaf builder returns only $type, $text, $render, $engine, $update and toString', () => {
		const id = rs.build.identifier('futures');
		expect([...Object.keys(id), ...Object.getOwnPropertyNames(Object.getPrototypeOf(id))].sort()).toEqual(['$engine', '$render', '$text', '$type', '$update', 'constructor', 'toString']);
	});

	it('a leaf not placed yet gives what it renders as its toString, so a string takes its text', () => {
		const id = rs.build.identifier('futures');
		expect(id.toString()).toBe(id.$render());
		expect(`use ${id};`).toBe('use futures;');
		expect(String(id)).toBe('futures');
	});

	it('a placed leaf read back has the kind members and $trivia positions', () => {
		const fn = rs.build.functionItem({ name: rs.build.identifier('f'), parameters: rs.build.parameters(), body: rs.build.block() });
		const name = identifier(rs, fn.name());
		expect(name.$text()).toBe('f');
		expect(typeof name.$equals).toBe('function');
		expect(typeof name.$trivia.leading).toBe('function');
		expect(typeof name.$trivia.trailing).toBe('function');
		expect(name.$trivia.leading()).toEqual([]);
	});

	it('trivia written through a leaf read from one holder stays at that site', () => {
		const b = rs.build;
		const id = b.identifier('f');
		const one = b.functionItem({ name: id, parameters: b.parameters(), body: b.block() });
		const two = b.functionItem({ name: id, parameters: b.parameters(), body: b.block() });
		one.name().$update((draft) => {
			draft.$trivia.with({ leading: [comment(rs, 'one')] });
		});
		expect(rs.render(one).toString()).toBe('fn /* one */ f() {}');
		expect(rs.render(two).toString()).toBe('fn f() {}');
	});

	it('a leaf read from one holder and placed in another is a new site, without the first site\'s trivia', () => {
		const b = rs.build;
		const one = b.awaitExpression(b.identifier('x'));
		const two = b.awaitExpression(one.expression());
		identifier(rs, two.expression()).$update((draft) => {
			draft.$trivia.with({ leading: [comment(rs, 'two')] });
		});
		expect(rs.render(one).toString()).toBe('x.await');
		expect(rs.render(two).toString()).toBe('/* two */ x.await');
	});

	it('a $with copy keeps the trivia written through its source\'s leaves at the slots it leaves alone', () => {
		const b = rs.build;
		const assignment = b.assignmentExpression({ left: b.identifier('a'), right: b.identifier('b') });
		identifier(rs, assignment.left()).$update((draft) => {
			draft.$trivia.with({ leading: [comment(rs, 'l')] });
		});
		identifier(rs, assignment.right()).$update((draft) => {
			draft.$trivia.with({ leading: [comment(rs, 'r')] });
		});
		expect(rs.render(assignment.$with.right(b.identifier('c'))).toString()).toBe('/* l */ a = c');
	});

	it('a list hands back one leaf node for an element, by index, by iteration and from items()', () => {
		const list = rs.build.arrayExpressionListElements(rs.build.identifier('a'), rs.build.identifier('b'));
		const first = identifier(rs, list[0]!);
		expect(typeof first.$trivia.leading).toBe('function');
		expect([...list][0]).toBe(first);
		expect(list.items()[0]).toBe(first);
	});

	it('a list whose elements a wrapper holds hands back a leaf node by index and by iteration', () => {
		const list = rs.build.typeArgumentsElements(rs.build.identifier('T'), rs.build.identifier('U'));
		const first = list[0] as { readonly $trivia?: { readonly leading?: unknown } };
		expect(typeof first.$trivia?.leading).toBe('function');
		expect([...list][0]).toBe(first);
	});

	it('a builder places a leaf literal as it places the text', () => {
		const id = rs.build.identifier('futures');
		expect(rs.render(rs.build.awaitExpression(id)).toString()).toBe(rs.render(rs.build.awaitExpression('futures')).toString());
	});
});

describe('a leaf literal placed in an object node by another engine of its language', () => {
	const rs = engines.object;

	it("an arena-built literal reads back as the holder kind's node, and trivia written through it renders", () => {
		const fn = rs.build.functionItem({ name: engines.arena.build.identifier('f'), parameters: rs.build.parameters(), body: rs.build.block() });
		const name = identifier(rs, fn.name());
		expect(typeof name.$equals).toBe('function');
		name.$update((draft) => {
			draft.$trivia.with({ leading: [comment(rs, 'c')] });
		});
		expect(rs.render(fn).toString()).toBe('fn /* c */ f() {}');
	});

	it("a literal another object engine built renders through its holder's engine once the builder's engine is disposed", async () => {
		const donor = await createEngine(rust, { nodeStorage: 'object' });
		let fn: ReturnType<Engine['build']['functionItem']>;
		try {
			fn = rs.build.functionItem({ name: donor.build.identifier('g'), parameters: rs.build.parameters(), body: rs.build.block() });
		} finally {
			donor.dispose();
		}
		expect(identifier(rs, fn.name()).$render()).toBe('g');
		expect(rs.render(fn).toString()).toBe('fn g() {}');
	});
});
