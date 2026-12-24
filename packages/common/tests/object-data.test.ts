import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import rust from '../../rust/src/index.ts';
import { dataOf } from '../src/handle.ts';
import { withDraft } from '../src/with-draft.ts';
import { repeatedUnder, storedUnder } from './support/stored-data.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
describe('the data object storage keeps for a root', () => {
	let engine: any;
	beforeAll(async () => void (engine = await rust.createEngine({ nodeStorage: 'object' })));
	afterAll(() => engine.dispose());

	const call = (name: string, ...args: any[]): any => engine.build.callExpression({ function: engine.build.identifier(name), arguments: engine.build.arguments(...args) });
	const commented = (node: any): any => node.$trivia.leading(engine.build.blockComment(' c '));

	it.each([
		['a setter', (node: any) => node.$with.function(engine.build.identifier('g'))],
		['a draft', (node: any) => withDraft(node, (draft: any, build: any) => (draft.function = build.identifier('g')))]
	])('is its own in the copy %s makes, and so is that of every part the copy keeps', (_, edit) => {
		const node = commented(call('f', commented(call('a')), call('b')));
		const made = edit(node);
		expect([String(made), String(node)]).toEqual(['/* c */ g(/* c */ a(), b())', '/* c */ f(/* c */ a(), b())']);
		expect(repeatedUnder(node, made)).toEqual([]);
	});

	it('is its own in the copy of a parsed node, which keeps the parts it read', () => {
		const node = engine.parse('fn f() { h(a(), b()); }').statements()[0].body().statements()[0].content().expression();
		const made = node.$with.function(engine.build.identifier('g'));
		expect(storedUnder(made)).not.toContain(dataOf(node));
		expect(dataOf(made)).not.toBe(dataOf(node));
	});

	it('stands at the first place of a node given twice, and a copy of it at the second', () => {
		const node = commented(call('a'));
		const own = dataOf(node);
		const made = call('f', node, node);
		expect(String(made)).toBe('f(/* c */ a(), /* c */ a())');
		expect(repeatedUnder(made)).toEqual([]);
		expect(storedUnder(made).filter((data) => data === own)).toHaveLength(1);
		expect(dataOf(made.arguments()[0].expression())).toBe(own);
	});

	it('is in one tree when its node is given to two', () => {
		const node = call('a');
		const [first, second] = [call('f', node), call('g', node)];
		expect(repeatedUnder(first, second)).toEqual([]);
		expect(storedUnder(first)).toContain(dataOf(node));
	});
});
