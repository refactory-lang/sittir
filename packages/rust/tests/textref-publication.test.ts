import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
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

const FIRST: Record<string, Edit> = {
	'renames a function': (root) => fn(root, 0).$update((d: any) => (d.name = 'h')),
	'takes a statement from another file': (root, _b, engine) => {
		const donor = engine.parse('fn q() {\n    zed;\n}\n').statements()[0].body().statements()[0];
		fn(root, 0).$update((d: any) => d.body.statements.push(donor));
	},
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

const END_REPLACED = (at: number): Edit => (root, _b, engine) => fn(root, 0).$update((d: any) => (d.parameters[at] = engine.parse('fn q(c:  C) {}\n').statements()[0].parameters()[0]));

beforeAll(() => void (publication.on = true));
afterAll(() => void (publication.on = false));

describe('a tree whose print was published', () => {
	it.each([0, 1])('stays as it is when item %i, an end of a changed list, was replaced, and prints the same again', async (at) => {
		using engine = await opened();
		const root = engine.parse(SOURCE);
		END_REPLACED(at)(root, engine.build, engine);
		const printed = String(root);
		expect(standsAsRead(root)).toBe(false);
		expect(String(root)).toBe(printed);
	});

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
