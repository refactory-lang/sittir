// A comment the parse places beside a node its holder keeps as a fixed token
// or a flag, which has no cell: the source parses and renders as itself in
// both storages, also when the holder is given its own values. Through its
// template the holder keeps a flag's comment beside the flag's keyword, and a
// comment before a token the render glues to the one before it keeps no space
// after it. A comment beside a named fixed token goes, as if the token were
// unnamed, to the slot beside it, and to none where only the inside of a kind
// with no inside is left.
// The holder is the innermost node whose render holds the keyword.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import rust from '../../rust/src/index.ts';
import typescript from '../../typescript/src/index.ts';

type Rebuilt = { $render(): unknown };
type Node = Rebuilt & { readonly $with: Record<string, (...values: unknown[]) => Rebuilt> } & Record<string, unknown>;
type Root = Rebuilt & { $query(): { readonly $descendants: Iterable<unknown> } };

const CASES = {
	rust: [
		['fn f() { let y = & /*c*/ mut x; }\n', 'mut', '&mut /*c*/ x'],
		['fn f() { let y = &mut /*c*/ x; }\n', 'mut', '&mut /*c*/ x'],
		['static /*d*/ mut X: u8 = 0;\n', 'mut', 'static /*d*/ mut X: u8 = 0;'],
		['fn f(&mut /*c*/ self) {}\n', 'mut', '&mut /*c*/ self'],
		['fn f() { let /*c*/ mut x = 1; }\n', 'mut', 'let /*c*/ mut x = 1;'],
		['fn f() { let mut /*c*/ x = 1; }\n', 'mut', 'let mut /*c*/ x = 1;'],
		['fn f(x: & /*c*/ mut u8) {}\n', 'mut', '& /*c*/ mut u8'],
		['fn f() { let &mut /*c*/ x = y; }\n', 'mut', '&mut /*c*/ x'],
		['fn f(x: *mut /*c*/ u8) {}\n', 'mut', '*mut /*c*/ u8'],
		['fn f() { let y = &raw mut /*c*/ x; }\n', 'mut', '&raw mut /*c*/ x'],
		['extern crate /*c*/ foo;\n', 'crate', 'extern crate /*c*/ foo;'],
		['pub(crate /*c*/) fn f() {}\n', 'crate', '(crate /*c*/)'],
		['pub(/*c*/ crate) fn f() {}\n', 'crate', '(/*c*/ crate)'],
		['fn f(& /*c*/ self) {}\n', 'self', '& /*c*/self'],
		['fn f(/*c*/ self) {}\n', 'self', 'self'],
		['fn f(self /*c*/) {}\n', 'self', 'self'],
		['pub(self /*c*/) fn f() {}\n', 'self', '(self /*c*/)']
	],
	typescript: [
		["let x = import /*c*/ ('a');\n", 'import', "import /*c*/('a')"],
		['function f(this /*c*/: T) {}\n', 'this', 'this /*c*/ : T'],
		['a?. /*c*/ [0];\n', '?.', 'a?. /*c*/[0]'],
		['a /*c*/ ?.[0];\n', '?.', 'a /*c*/?.[0]'],
		['class C extends B { override /*c*/ m() {} }\n', 'override', 'override /*c*/ m() {}'],
		['class C extends B { /*c*/ override m() {} }\n', 'override', 'override m() {}'],
		['class C { constructor(override /*c*/ x: T) {} }\n', 'override', 'override /*c*/ x: T']
	]
} as const;

const STORAGES = ['arena', 'object'] as const;

interface Reader {
	parse(source: string): unknown;
	readonly diagnostics: { renderTemplates(node: Node): string };
}

async function enginesOf(storage: (typeof STORAGES)[number]): Promise<Record<keyof typeof CASES, Reader>> {
	const rs = await sharedEngine(() => createEngine(rust, { nodeStorage: storage }));
	const ts = await sharedEngine(() => createEngine(typescript, { nodeStorage: storage }));
	return { rust: rs as unknown as Reader, typescript: ts as unknown as Reader };
}

const engines = { arena: await enginesOf('arena'), object: await enginesOf('object') };

const isNode = (value: unknown): value is Node => value !== null && typeof value === 'object' && '$with' in value;

function holderOf(root: Root, keyword: string): Node {
	const holders = [root, ...root.$query().$descendants].filter(isNode).filter((node) => String(node.$render()).includes(keyword));
	const innermost = holders.reduce((best, node) => (String(node.$render()).length <= String(best.$render()).length ? node : best));
	return innermost;
}

function rebuilds(holder: Node): string[] {
	return Object.keys(holder.$with)
		.filter((slot) => typeof holder.$with[slot] === 'function' && typeof holder[slot] === 'function')
		.map((slot) => {
			const value = (holder[slot] as () => unknown)();
			return String((Array.isArray(value) ? holder.$with[slot]!(...value) : holder.$with[slot]!(value)).$render());
		});
}

describe.each(STORAGES)('a comment beside a node its holder keeps as a fixed token or a flag, in %s storage', (storage) => {
	for (const name of ['rust', 'typescript'] as const) {
		for (const [source, keyword, written] of CASES[name]) {
			it(`${name} ${JSON.stringify(source)} renders as its source, and its holder through its template as ${JSON.stringify(written)}`, () => {
				const engine = engines[storage][name];
				const root = engine.parse(source) as Root;
				expect(String(root.$render())).toBe(source);
				const holder = holderOf(root, keyword);
				expect(engine.diagnostics.renderTemplates(holder)).toBe(written);
				const all = rebuilds(holder);
				expect(all.length).toBeGreaterThan(0);
				expect(new Set(all)).toEqual(new Set([String(holder.$render())]));
			});
		}
	}
});
