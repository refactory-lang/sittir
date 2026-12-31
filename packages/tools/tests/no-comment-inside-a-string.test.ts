// A comment set beside a piece of a string would be printed inside the string
// and become part of its value, so it is refused by name and the string keeps
// what it held. The expression inside an interpolation still takes one, since
// the language reads comments there, and so does the string as a whole.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { languageByName } from '../src/languages.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
interface Case {
	readonly source: string;
	/** The texts of the string's pieces, each of which is asked on both sides. */
	readonly pieces: readonly string[];
	/** The texts of nodes that take a comment: the whole string, and a name in an interpolation. */
	readonly around: readonly string[];
}

const CASES: Readonly<Record<string, Case>> = {
	java: { source: 'class A { String x = "one\\ntwo"; }\n', pieces: ['one', '\\n', 'two'], around: ['"one\\ntwo"'] },
	typescript: { source: 'const x = `one\\n${name}two`;\n', pieces: ['one', '\\n', '${name}', 'two'], around: ['`one\\n${name}two`', 'name'] },
	python: { source: 'x = f"""one\\n{name}two"""\n', pieces: ['one', '\\n', '{name}', 'two'], around: ['f"""one\\n{name}two"""'] },
	csharp: { source: 'var x = $"one\\n{name}two";\n', pieces: ['one', '\\n', '{name}', 'two'], around: ['$"one\\n{name}two"', 'name'] },
	rust: { source: 'const X: &str = "one\\ntwo";\n', pieces: ['one', '\\n', 'two'], around: ['"one\\ntwo"'] },
	go: { source: 'package p\n\nvar x = "one\\ntwo"\n', pieces: ['one', '\\n', 'two'], around: ['"one\\ntwo"'] },
	scm: { source: '(#eq? @a "one\\ntwo")\n', pieces: ['one', '\\n', 'two'], around: [] }
};

const commentOf = (grammar: string, engine: any): unknown => (grammar === 'java' ? engine.build.blockComment(' note ') : grammar === 'python' ? '# note' : grammar === 'scm' ? '; note' : '/* note */');

describe.each(['object', 'arena'] as const)('in %s storage', (nodeStorage) => {
	it.each(Object.entries(CASES))('%s: a piece of a string takes no comment', async (grammar, { source, pieces, around }) => {
		using engine: any = await createEngine((await languageByName(grammar)) as any, { nodeStorage });
		const nodesOf = (root: any, text: string): readonly any[] => [...root.$query().$descendants].filter((node: any) => typeof node === 'object' && engine.render(node).toString() === text);
		const set = (node: any, side: string) => node.$update((draft: any) => void draft.$trivia.with({ [side]: [commentOf(grammar, engine)] }));
		const taken: string[] = [];
		for (const text of pieces) {
			for (const side of ['leading', 'trailing']) {
				const count = nodesOf(engine.parse(source), text).length;
				expect(count, `the source has the piece ${text}`).toBeGreaterThan(0);
				for (let at = 0; at < count; at++) {
					const root = engine.parse(source);
					try {
						set(nodesOf(root, text)[at], side);
						taken.push(`${side} ${text}: ${engine.render(root).toString()}`);
					} catch (error) {
						expect((error as Error).message).toContain('holds no comment');
						expect(engine.render(root).toString()).toBe(source);
					}
				}
			}
		}
		expect(taken).toEqual([]);
		for (const text of around) {
			const root = engine.parse(source);
			set(nodesOf(root, text)[0], 'leading');
			expect(engine.parse(engine.render(root).toString()).$errors).toEqual([]);
		}
	});
});
