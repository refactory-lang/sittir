import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { publication } from '../../common/src/built-arena.ts';
import { arenaRefOf } from '../../common/src/built-ref.ts';
import { getActiveBackend } from '../src/backend.ts';
import rust from '../src/index.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Edit = (root: any, build: any, engine: any) => void;

const backend = getActiveBackend();
if (backend.name !== 'native') throw new Error(`native backend unavailable: ${backend.reason}`);

const opened = async (): Promise<any> => createEngine(rust, { nodeStorage: 'arena' });
const standsAsRead = (node: object): boolean => {
	const { arena, at } = arenaRefOf(node)!;
	return arena.standsAsRead(at!);
};

const SOURCE = '// top\nfn f(a:   A, b: B) -> R {\n    x;\n    y  +  1;\n}\n\nfn g() {\n    if i {\n        i;\n    }\n}\n';

const fn = (root: any, at: number): any => root.statements()[at];

const PARAMETER_REPLACED = (at: number): Edit => (root, _b, engine) => fn(root, 0).$update((d: any) => (d.parameters[at] = engine.parse('fn q(c:  C) {}\n').statements()[0].parameters()[0]));

const FIRST: Record<string, Edit> = {
	'renames a function': (root) => fn(root, 0).$update((d: any) => (d.name = 'h')),
	'takes a statement from another file': (root, _b, engine) => {
		const donor = engine.parse('fn q() {\n    zed;\n}\n').statements()[0].body().statements()[0];
		fn(root, 0).$update((d: any) => d.body.statements.push(donor));
	},
	'replaces the first parameter': PARAMETER_REPLACED(0),
	'replaces the last parameter': PARAMETER_REPLACED(1),
	'removes a statement': (root) => fn(root, 0).$update((d: any) => d.body.statements.shift()),
	'adds a built statement': (root, b) => fn(root, 1).$update((d: any) => d.body.statements.push(b.expressionStatement(b.identifier('w'))))
};

const SECOND: Record<string, Edit> = {
	'renames the other function': (root) => fn(root, 1).$update((d: any) => (d.name = 'k')),
	'renames the first function again': (root) => fn(root, 0).$update((d: any) => (d.name = 'm')),
	'removes the first parameter': (root) => fn(root, 0).$update((d: any) => d.parameters.shift()),
	'removes the last statement of the first block': (root) => fn(root, 0).$update((d: any) => d.body.statements.pop()),
	'swaps the two functions': (root) => root.$update((d: any) => d.statements.reverse()),
	'removes the first statement of the second block': (root) => fn(root, 1).$update((d: any) => d.body.statements.shift())
};

const BROKEN = 'fn f() {}\n@\nfn g() {}\n\nfn k() {}\n';

beforeAll(() => void (publication.on = true));
afterAll(() => void (publication.on = false));

describe('a tree whose print was published', () => {
	it('stays as it is while publication is off', async () => {
		using engine = await opened();
		const root = engine.parse(SOURCE);
		FIRST['renames a function']!(root, engine.build, engine);
		publication.on = false;
		const printed = String(root);
		publication.on = true;
		expect(standsAsRead(root)).toBe(false);
		expect(String(root)).toBe(printed);
	});

	it('prints an `ERROR` before a changed item with the item, after the result that took the item in was published', async () => {
		using engine = await opened();
		const root = engine.parse(BROKEN);
		const item = fn(root, 1).$with.name(engine.build.identifier('h'));
		const result = root.$with.statements(fn(root, 0), item);
		expect(String(result)).toBe('fn f() {}\n@\nfn h() {}\n');
		expect(standsAsRead(result)).toBe(true);
		expect(String(item)).toBe('@\nfn h() {}');
		expect(String(fn(result, 1))).toBe('@\nfn h() {}');
	});

	it('prints an `ERROR` before an item nothing changed with the item, after its tree was published', async () => {
		using engine = await opened();
		const root = engine.parse(BROKEN);
		FIRST['renames a function']!(root, engine.build, engine);
		const printed = String(root);
		expect(printed).toBe('fn h() {}\n@\nfn g() {}\n\nfn k() {}\n');
		expect(standsAsRead(root)).toBe(true);
		expect(String(fn(root, 1))).toBe('@\nfn g() {}');
		const fresh = engine.parse(printed);
		SECOND['swaps the two functions']!(fresh, engine.build, engine);
		SECOND['swaps the two functions']!(root, engine.build, engine);
		expect(String(root)).toBe(String(fresh));
	});

	it.each([
		['a built comment', (b: any) => b.lineComment(' note')],
		['a comment given as text', () => '/* note */']
	])('stands in its output with %s that an edit wrote before an item, and takes edits as a fresh read of its print does', async (_what, comment) => {
		using engine = await opened();
		const root = engine.parse(SOURCE);
		fn(root, 1).$update((d: any) => void (d.$trivia.leading = [comment(engine.build)]));
		const printed = String(root);
		expect(standsAsRead(root)).toBe(true);
		expect(String(root)).toBe(printed);
		for (const second of ['renames the other function', 'swaps the two functions'] as const) {
			const fresh = engine.parse(String(root));
			SECOND[second]!(fresh, engine.build, engine);
			SECOND[second]!(root, engine.build, engine);
			expect(String(root)).toBe(String(fresh));
		}
	});

	it.each([0, 1])('prints each of two equal items alone as it stands, after the one put at %i was changed', async (at) => {
		using engine = await opened();
		const root = engine.parse('type A = B<C>;\n');
		const items = (): any => fn(root, 0).value().typeArguments();
		fn(root, 0).value().$update((d: any) => void d.typeArguments.push(d.typeArguments[0]));
		items()[at].$update((d: any) => void (d.content = engine.build.identifier('X')));
		const expected = at === 0 ? ['X', 'C'] : ['C', 'X'];
		expect(String(root)).toBe(`type A = B<${expected.join(', ')}>;\n`);
		expect(Array.from(items(), String)).toEqual(expected);
	});

	for (const [first, edit] of Object.entries(FIRST)) {
		it(`prints the same again and stands in its output after it ${first}`, async () => {
			using engine = await opened();
			const root = engine.parse(SOURCE);
			edit(root, engine.build, engine);
			expect(standsAsRead(root)).toBe(false);
			const printed = String(root);
			expect(standsAsRead(root)).toBe(true);
			expect(String(root)).toBe(printed);
			expect(String(engine.parse(printed))).toBe(printed);
		});

		for (const [second, next] of Object.entries(SECOND)) {
			it(`prints an edit that ${second} as a fresh read of its output does, after it ${first}`, async () => {
				using engine = await opened();
				const root = engine.parse(SOURCE);
				edit(root, engine.build, engine);
				const printed = String(root);
				const fresh = engine.parse(printed);
				let expected: string;
				try {
					next(fresh, engine.build, engine);
					expected = String(fresh);
				} catch (refused) {
					expect(() => next(root, engine.build, engine)).toThrow((refused as Error).message);
					return;
				}
				next(root, engine.build, engine);
				expect(String(root)).toBe(expected);
			});
		}
	}
});
