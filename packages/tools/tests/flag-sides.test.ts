import { describe, expect, it } from 'vitest';
import { createEngine, snapshotOf } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import { languageByName } from '../src/languages.ts';
import { loadSlotAccessorOf, slotValuesOf, walkWrappedTree, type TypedNode } from '../src/validate/common.ts';

type Grammar = 'rust' | 'typescript' | 'python' | 'csharp';
type Edited = TypedNode & { readonly $with: Record<string, (value: boolean) => Edited>; $render(): unknown };

const CASES: readonly (readonly [Grammar, string, string, string, string])[] = [
	['rust', 'const /* c */ fn f() {}\n', 'const', 'const /* c */ fn f() {}', 'fn f() {}'],
	['rust', 'unsafe /* c */ fn f() {}\n', 'unsafe', 'unsafe /* c */ fn f() {}', 'fn f() {}'],
	['rust', 'impl S {\n    default /* c */ fn f() {}\n}\n', 'defaultness', 'default /* c */ fn f() {}', 'fn f() {}'],
	['rust', 'static /*d*/ mut X: i32 = 1;\n', 'mutable', 'static /*d*/ mut X: i32 = 1;', 'static X: i32 = 1;'],
	['rust', 'fn g() {\n    let mut /*c*/ x = 1;\n}\n', 'mutable', 'let mut /*c*/ x = 1;', 'let x = 1;'],
	['rust', 'fn g() {\n    let mut /* c */ _ = 1;\n}\n', 'mutable', 'let mut /* c */ _ = 1;', 'let _ = 1;'],
	['rust', 'fn g() {\n    let &mut /* c */ _ = y;\n}\n', 'exclusive', '&mut /* c */ _', '&_'],
	['typescript', 'async /* c */ function f() {}\n', 'async', 'async /* c */ function f() {}', 'function f() {}\n'],
	['typescript', 'class C {\n  static /* c */ async m() {}\n}\n', 'static', 'static /* c */ async m() {}', 'async m() {}'],
	['python', 'async \\\ndef f(): pass\n', 'async', 'async \\\ndef f(): pass', 'def f(): pass'],
	['typescript', 'class C {\n  static /* c */ x = 1;\n}\n', 'static', 'static /* c */ x = 1', 'x = 1'],
	['typescript', 'class C {\n  readonly /* c */ x = 1;\n}\n', 'readonly', 'readonly /* c */ x = 1', 'x = 1'],
	['csharp', 'static class C {\n    static void M(this /* c */ T x) {\n    }\n}\n', 'extension', 'this /* c */ T x', 'T x'],
	['csharp', 'class C {\n    void M() {\n        var f = static /* c */ () => 1;\n    }\n}\n', 'static', 'static /* c */ () => 1', '() => 1']
];

// A csharp snapshot keeps no source layout yet, so only its holder's render is compared.
const SNAPSHOT_CASES = CASES.filter((row): row is readonly [Exclude<Grammar, 'csharp'>, string, string, string, string] => row[0] !== 'csharp');

describe.each(['object', 'arena'] as const)('a comment beside a flag is the flag side, in %s storage', async (nodeStorage) => {
	const engines = {
		rust: await sharedEngine(async () => createEngine(await languageByName('rust'), { nodeStorage })),
		typescript: await sharedEngine(async () => createEngine(await languageByName('typescript'), { nodeStorage })),
		python: await sharedEngine(async () => createEngine(await languageByName('python'), { nodeStorage })),
		csharp: await sharedEngine(async () => createEngine(await languageByName('csharp'), { nodeStorage }))
	};
	const snapshotRenders: Record<Exclude<Grammar, 'csharp'>, (source: string) => string> = {
		rust: (source) => String(engines.rust.render(snapshotOf(engines.rust.parse(source)))),
		typescript: (source) => String(engines.typescript.render(snapshotOf(engines.typescript.parse(source)))),
		python: (source) => String(engines.python.render(snapshotOf(engines.python.parse(source))))
	};
	const accessors = { rust: await loadSlotAccessorOf('rust'), typescript: await loadSlotAccessorOf('typescript'), python: await loadSlotAccessorOf('python'), csharp: await loadSlotAccessorOf('csharp') };
	const holderOf = (grammar: Grammar, root: unknown, flag: string): Edited => {
		let holder: TypedNode | undefined;
		walkWrappedTree(root, accessors[grammar], (node) => {
			if (holder === undefined && slotValuesOf(node, accessors[grammar]).some(([slot, value]) => slot === `_${flag}` && value === true)) holder = node;
		});
		if (holder === undefined) throw new Error(`no node holds ${flag} set`);
		return holder as Edited;
	};

	it.each(SNAPSHOT_CASES)('%s %j renders as its source from its structure', (grammar, source) => {
		expect(snapshotRenders[grammar](source)).toBe(source);
	});

	it.each(CASES)('%s %j keeps the comment through a $with that keeps %s', (grammar, source, flag, kept) => {
		const holder = holderOf(grammar, engines[grammar].parse(source), flag);
		const edited = holder.$with[flag]!(true);
		expect(edited).not.toBe(holder);
		expect(String(edited.$render())).toBe(kept);
	});

	it.each(CASES)('%s %j drops the comment with %s turned off', (grammar, source, flag, _kept, off) => {
		const holder = holderOf(grammar, engines[grammar].parse(source), flag);
		expect(String(holder.$with[flag]!(false).$render())).toBe(off);
	});
});
