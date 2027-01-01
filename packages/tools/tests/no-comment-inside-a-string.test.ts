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

type Path = readonly (string | number)[];

const isNode = (value: any): boolean => typeof value === 'object' && value !== null && typeof value.$type === 'number';

/** Every node under `node` with the slots and indices that reach it in the draft. */
function* placesOf(node: any, path: Path = []): Generator<readonly [node: any, path: Path]> {
	yield [node, path];
	for (const slot of Object.keys(node.$with ?? {})) {
		const held = typeof node[slot] === 'function' ? node[slot]() : undefined;
		if (isNode(held)) yield* placesOf(held, [...path, slot]);
		else if (typeof held === 'object' && held !== null) {
			// A list draft exposes the stored groups directly. An ordinary slot named items keeps its key.
			const list = slot === 'items' && Symbol.iterator in node ? path : [...path, slot];
			for (const [at, item] of [...held].entries()) if (isNode(item)) yield* placesOf(item, [...list, at]);
		}
	}
}

const partAt = (draft: any, path: Path): any => path.reduce((part, key) => part[key], draft);

/** Each way a comment gets beside a part of a draft. */
const WAYS: readonly (readonly [title: string, write: (part: any, side: string, comment: unknown) => void])[] = [
	['as the array of its side', (part, side, comment) => (part.$trivia[side] = [comment])],
	['by push', (part, side, comment) => part.$trivia[side].push(comment)],
	['by splice', (part, side, comment) => part.$trivia[side].splice(0, 0, comment)],
	['at an index', (part, side, comment) => (part.$trivia[side][0] = comment)]
];

describe.each(['object', 'arena'] as const)('in %s storage', (nodeStorage) => {
	const opened = async (grammar: string, text: string) => {
		const engine: any = await createEngine((await languageByName(grammar)) as any, { nodeStorage });
		const placesIn = (root: any, wanted: string): readonly (readonly [node: any, path: Path])[] => [...placesOf(root)].filter(([node]) => engine.render(node).toString() === wanted);
		return { engine, comment: commentOf(grammar, engine), read: () => engine.parse(text), placesIn };
	};

	it.each(Object.entries(CASES))("%s: a piece of a string takes no comment by its own $update or $trivia.with", async (grammar, { source, pieces }) => {
		const { engine, comment, read, placesIn } = await opened(grammar, source);
		using _ = engine;
		for (const text of pieces) {
			for (const at of placesIn(read(), text).keys()) {
				for (const side of ['leading', 'trailing']) {
					const root = read();
					const [node] = placesIn(root, text)[at]!;
					expect(() => node.$update((draft: any) => void (draft.$trivia[side] = [comment])), `${side} ${text}`).toThrow('holds no comment');
					if (node.$trivia.with !== undefined) expect(() => node.$trivia.with({ [side]: [comment] }), `${side} ${text}`).toThrow('holds no comment');
					expect(engine.render(root).toString()).toBe(source);
				}
			}
		}
	});

	describe.each(['$update', '$withEdits'] as const)('through %s of the tree', (editor) => {
		it.each(Object.entries(CASES))('%s: a piece of a string takes no comment, and what stands around it does', async (grammar, { source, pieces, around }) => {
			const { engine, comment, read, placesIn } = await opened(grammar, source);
			using _ = engine;
			for (const text of pieces) {
				const places = placesIn(read(), text);
				expect(places.length, `the source has the piece ${text}`).toBeGreaterThan(0);
				for (const [, path] of places) {
					for (const side of ['leading', 'trailing']) {
						for (const [title, write] of WAYS) {
							const root = read();
							expect(() => root[editor]((draft: any) => void write(partAt(draft, path), side, comment)), `${side} ${text}, ${title}`).toThrow('holds no comment');
							expect(engine.render(root).toString()).toBe(source);
						}
					}
				}
			}
			for (const text of around) {
				for (const [title, write] of WAYS) {
					const root = read();
					const [[, path]] = placesIn(root, text) as [readonly [any, Path]];
					const edited = root[editor]((draft: any) => void write(partAt(draft, path), 'leading', comment)) ?? root;
					const printed = engine.render(edited).toString();
					expect(printed, title).toContain('note');
					expect(engine.parse(printed).$errors, title).toEqual([]);
				}
			}
		});

		it('a comment of the draft moved beside a piece of a string is refused, and one moved beside the string is not', async () => {
			using engine: any = await createEngine((await languageByName('typescript')) as any, { nodeStorage });
			const source = '/* note */ const x = `one${name}two`;\n';
			const move = (to: (string: any) => any): string => {
				const root = engine.parse(source);
				const edited = root[editor]((draft: any) => {
					const [statement] = draft.statements;
					to(statement.declarators[0].value).$trivia.leading.push(...statement.$trivia.leading.splice(0));
				});
				return String(engine.render(edited ?? root));
			};
			for (const at of [0, 1, 2]) expect(() => move((string) => string.elements[at])).toThrow('holds no comment');
			expect(move((string) => string)).toBe('const x = /* note */ `one${name}two`;\n');
		});
	});
});
