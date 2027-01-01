// The slots of a directive hold neither the blanks between its tokens nor a
// comment behind them, so a directive keeps its whole text beside them: it
// prints that text wherever it stands, until one of its slots changes. So
// does a part of it that is several tokens.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { coordinateOf } from '@semmetree/common/utils';
import language from '../src/index.ts';

const DIRECTIVES = [
	['#line  1   // c', '#line 1'],
	['#line  ( 1 , 2 ) - ( 3 , 4 ) "f"  // c', '#line( 1 , 2 ) - ( 3 , 4 ) "f"'],
	['#region   R  // three', '#region R  // three'],
	['#endregion   x', '#endregion x'],
	['#define  FOO  // c', '#define FOO  // c'],
	['#undef  FOO', '#undef FOO'],
	['#pragma  warning  disable  1 , 2 // z', '#pragma warning  disable  1 , 2'],
	['#error   no  way', '#error no  way'],
	['#warning   hm', '#warning hm']
] as const;

describe.each(['object', 'arena'] as const)('the text of a directive, in %s storage', (nodeStorage) => {
	const open = (): Promise<any> => createEngine(language, { nodeStorage });
	const directiveOf = (root: any): any => [...root.$trivia.leading(), ...root.$query().$descendants.at(0).$trivia.leading()].find((entry: unknown) => typeof entry === 'object');
	const place = (root: any, ...leading: any[]): any => root.$update((draft: any) => void (draft.$trivia.leading = leading)) ?? root;

	it.each(DIRECTIVES)('stays as its source has it in every copy, after what it was read from is released: %s', async (text, written) => {
		using engine = await open();
		const root = engine.parse(`${text}\nclass A {}\n`);
		const first = engine.parse('class B {}\n');
		place(first, directiveOf(root));
		engine.release(root);
		const second = engine.parse('class C {}\n');
		place(second, ...first.$trivia.leading(), ...first.$trivia.leading());
		const edited = first.$with.statements(...second.statements());
		expect([first, second, edited].map(String)).toEqual([`${text}\nclass B {}\n`, `${text}\n${text}\nclass C {}\n`, `${text}\nclass C {}\n`]);
		const [carried] = edited.$trivia.leading();
		const [slot] = Object.keys(carried.$with);
		expect([String(carried), String(carried.$with[slot!](carried[slot!]()))]).toEqual([`${text}\n`, `${written}\n`]);
	});

	it('gives way to its slots when one changes, or something inside one does', async () => {
		using engine = await open();
		const placed = (): any => {
			const root = engine.parse('class B {}\n');
			place(root, directiveOf(engine.parse('#line  1   "f"  // c\nclass A {}\n')));
			return root;
		};
		const edit = (change: (directive: any) => void): string => {
			const root = placed();
			change(root.$trivia.leading()[0]);
			return String(root);
		};
		expect([
			edit((directive) => directive.content().integerLiteral().$update((draft: any) => void (draft.content = '9'))),
			edit((directive) => directive.content().$update((draft: any) => void (draft.integerLiteral = '9'))),
			edit((directive) => directive.$update((draft: any) => void (draft.content.integerLiteral = '9'))),
			edit((directive) => directive.$update(() => {}))
		]).toEqual(['#line 9 "f"\nclass B {}\n', '#line 9 "f"\nclass B {}\n', '#line 9 "f"\nclass B {}\n', '#line  1   "f"  // c\nclass B {}\n']);
	});

	it('holds none of the bytes of the file it was read from', async () => {
		using engine = await open();
		const kept = (padding: number): unknown => {
			const root = engine.parse(`#line  1   // c\nclass A { string a = "${'x'.repeat(padding)}"; }\n`);
			const other = engine.parse('class B {}\n');
			place(other, directiveOf(root));
			engine.release(root);
			const taken = [coordinateOf(other.$trivia.leading()[0]), engine.diagnostics.arenaMemory?.()?.chunks];
			const printed = String(other);
			engine.release(other);
			return [taken, printed];
		};
		kept(0);
		const small = kept(0);
		expect(small).toEqual([[undefined, nodeStorage === 'arena' ? expect.any(Number) : undefined], '#line  1   // c\nclass B {}\n']);
		expect(kept(4 << 20)).toEqual(small);
	});
});
