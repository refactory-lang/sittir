// A block comment that stands between two fixed tokens of a node, or that a
// scanner passed over on its way to a token, lies in no slot and on no side of
// a node. It is a token of the source all the same: the line break inside it
// keeps the source's spelling, while the breaks between the tokens take the
// render's line ending.
//
// Arena storage has no trace of such a comment in its records, so its render
// takes the comment's break for layout.
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createEngine } from '@sittir/common';
import { languageByName } from '../src/languages.ts';
import { releaseTrackedEngines } from './helpers/track-engines.ts';

vi.mock('@sittir/common', async (importOriginal) => (await import('./helpers/track-engines.ts')).trackingEngines(await importOriginal<typeof import('@sittir/common')>()));
afterAll(releaseTrackedEngines);

const NEWLINES = ['\n', '\r\n'] as const;
const SPELLINGS = [
	['\n', '\r\n'],
	['\r\n', '\n']
] as const;

/** Each source, `n` where layout breaks a line and `t` where the comment does. */
const CASES = [
	['csharp', 'after `break`', (n: string, t: string) => `class A {${n}  void F() { while (x) { break /* a${t}b */; } }${n}}${n}`],
	['csharp', 'after `continue`', (n: string, t: string) => `class A {${n}  void F() { while (x) { continue /* a${t}b */; } }${n}}${n}`],
	['csharp', 'inside `new()`', (n: string, t: string) => `class A<T>${n}  where T : new(/* a${t}b */) { }${n}`],
	['csharp', 'before the parentheses of `new()`', (n: string, t: string) => `class A<T>${n}  where T : new /* a${t}b */ () { }${n}`],
	['rust', 'inside a unit expression', (n: string, t: string) => `fn f() {${n}    let x = (/* a${t}b */);${n}}${n}`],
	['rust', 'inside a unit type', (n: string, t: string) => `fn f() -> (/* a${t}b */) {${n}}${n}`],
	['typescript', 'inside `unique symbol`', (n: string, t: string) => `let a: unique /* a${t}b */ symbol;${n}let b;${n}`],
	['typescript', "inside a getter's parentheses", (n: string, t: string) => `class A {${n}  get a(/* a${t}b */) { }${n}}${n}`],
	['typescript', 'on its own line before `?`', (n: string, t: string) => `a${n}/* a${t}b */ ? c : d;${n}`]
] as const;

describe.each(['object', 'arena'] as const)('a comment no node holds, in %s storage', (nodeStorage) => {
	const cases = CASES.flatMap(([grammar, label, source]) => SPELLINGS.map(([own, newline]) => [grammar, label, own, newline, source] as const));
	const check = nodeStorage === 'arena' ? it.fails : it;

	check.each(cases)('%s, %s: keeps its line break, read with %j and written with %j', async (grammar, _, own, newline, source) => {
		const engine = await createEngine(await languageByName(grammar), { nodeStorage, render: { layout: { newline } } });
		const root = engine.parse(source(own, own)) as any;
		expect(root.$errors).toEqual([]);
		expect(String(engine.render(root))).toBe(source(newline, own));
	});

	it.each(CASES)("%s, %s: stands as its source spells it where that is the render's line ending", async (grammar, _, source) => {
		for (const newline of NEWLINES) {
			const engine = await createEngine(await languageByName(grammar), { nodeStorage, render: { layout: { newline } } });
			expect(String(engine.render(engine.parse(source(newline, newline)) as never))).toBe(source(newline, newline));
		}
	});
});
