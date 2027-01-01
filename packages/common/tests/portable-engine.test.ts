import { describe, expect, it } from 'vitest';
import python from '@semmetree/python';
import rust from '@semmetree/rust';
import typescript from '@semmetree/typescript';
import { createEngine } from '../src/create-engine.ts';
import { ParseErrors } from '../src/parse-errors.ts';
import { recordOf } from '../src/utils.ts';

const SOURCE = 'if a:\n    b\n';
const IF = { $path: 'statement.if', condition: 'a', statements: ['b'], alternative: [] };

const keptIn = (value: unknown, isNode: (value: unknown) => boolean): readonly unknown[] =>
	isNode(value) ? [value] : typeof value !== 'object' || value === null ? [] : Object.values(value).flatMap((held) => keptIn(held, isNode));

describe.each(['arena', 'object'] as const)('a portable surface on %s storage', (nodeStorage) => {
	it('parses into structures and renders what its builders make of them', async () => {
		using engine = await createEngine(python, { api: 'portable', nodeStorage });
		const file = engine.parse(SOURCE);
		expect(file).toEqual({ $path: 'file', statements: [IF] });
		expect(engine.parse(new TextEncoder().encode(SOURCE))).toEqual(file);
		const built = engine.build.file(file);
		expect(recordOf(built) === undefined).toBe(nodeStorage === 'object');
		expect(engine.render(built).toString()).toBe(SOURCE);
	});

	it('builds a file from what it read, in rust and typescript too', async () => {
		using inRust = await createEngine(rust, { api: 'portable', nodeStorage });
		using inTypescript = await createEngine(typescript, { api: 'portable', nodeStorage });
		const [main, call] = ['fn main() {}\n', 'f(a);\n'];
		expect(inRust.render(inRust.build.file(inRust.parse(main))).toString()).toBe(main);
		expect(inTypescript.render(inTypescript.build.file(inTypescript.parse(call))).toString()).toBe(call);
	});

	it("projects a node a strict engine of its language parsed, and refuses another language's", async () => {
		using engine = await createEngine(python, { api: 'portable', nodeStorage });
		using strict = await createEngine(python, { api: 'strict', nodeStorage });
		using other = await createEngine(typescript, { api: 'strict', nodeStorage });
		expect(engine.project(strict.parse(SOURCE))).toEqual(engine.parse(SOURCE));
		expect(() => engine.project(other.parse('a;') as never)).toThrow('cannot project a typescript node through a python engine');
		expect(() => engine.render(other.parse('a;') as never).toString()).toThrow('cannot render a typescript node through a python engine');
	});

	it('keeps a node the vocabulary has no path for, which isNode tells apart, and reports it', async () => {
		using engine = await createEngine(python, { api: 'portable', nodeStorage });
		using strict = await createEngine(python, { api: 'strict', nodeStorage });
		const reasons: string[] = [];
		const broken = engine.project(strict.parse('x = $\n'), (_, carry) => reasons.push(carry.reason));
		expect(reasons).toEqual(['error']);
		expect(engine.isNode(broken) || engine.isNode((broken as unknown as { readonly statements: readonly unknown[] }).statements[0])).toBe(true);
		expect(engine.isNode(engine.parse(SOURCE))).toBe(false);
	});

	it.each([
		['its error sits deep in a list', python, 'f([a, [b, = 1]])\nc\n'],
		['its error sits in one statement', python, 'x = = 1\ny\n']
	])('keeps the tree of a source that keeps a node, so the node still renders when %s', async (_, language, source) => {
		using engine = await createEngine(language, { api: 'portable', nodeStorage });
		const file = engine.parse(source);
		for (let i = 0; i < 200; i++) engine.parse(`other = ${i}\n`);
		const held = keptIn(file, engine.isNode);
		expect(held.length).toBeGreaterThan(0);
		for (const node of held) expect(source).toContain(engine.render(node as never).toString().trim());
		expect(engine.render(engine.build.file(file)).toString()).toBe(source);
	});

	it('returns the file of a source whose only error is a token the parser inserted, which takes no text', async () => {
		using engine = await createEngine(typescript, { api: 'portable', nodeStorage });
		using strict = await createEngine(typescript, { api: 'strict', nodeStorage });
		const source = '[, a, , b, , , , s, , , ] $ \n';
		expect(strict.parse(source).$errors).toMatchObject([{ kind: 'missing', span: { start: 25, end: 25 } }]);
		const file = engine.parse(source);
		expect(file).toMatchObject({ $path: 'file', statements: [{ $path: 'expression.member', property: '$' }] });
		expect(keptIn(file, engine.isNode)).toEqual([]);
	});

	it.each([
		['an error on the file itself', typescript, 'a;\n  é; b $ \n', 'the source does not read as a typescript file: 1 syntax error, the first at line 2, column 6'],
		['several', python, 'async = 4\nawait = 5\nprint async, await\n', 'the source does not read as a python file: 3 syntax errors, the first at line 1, column 1']
	] as const)('throws for %s, naming the first in lines and characters', async (_, language, source, message) => {
		using engine = await createEngine(language as typeof python, { api: 'portable', nodeStorage });
		using strict = await createEngine(language as typeof python, { api: 'strict', nodeStorage });
		const errors = strict.parse(source).$errors;
		let thrown: unknown;
		try {
			engine.parse(source);
		} catch (cause) {
			thrown = cause;
		}
		expect(thrown).toBeInstanceOf(ParseErrors);
		expect((thrown as ParseErrors).message).toBe(message);
		expect((thrown as ParseErrors).errors).toEqual(errors);
	});
});

describe('the tree of a portable parse in arena storage', () => {
	const treeAfter = async (source: string): Promise<string> => {
		let root: unknown;
		using engine = await createEngine(python, { api: 'portable', nodeStorage: 'arena', intercept: [{ parse: (_, next) => (root = next()) as never }] });
		try {
			engine.parse(source);
		} catch (cause) {
			if (!(cause instanceof ParseErrors)) throw cause;
		}
		try {
			return engine.render(root as never).toString();
		} catch (cause) {
			return (cause as Error).message;
		}
	};

	it('is freed when no node of it stays', async () => {
		expect(await treeAfter(SOURCE)).toMatch(/was released/);
	});

	it('is freed when the source has no file to return', async () => {
		expect(await treeAfter('a\n)\n')).toMatch(/was released/);
	});

	it('lasts while a node of it stays', async () => {
		expect(await treeAfter('x = = 1\n')).toBe('x = = 1\n');
	});
});

describe.each([
	['arena', /was released/],
	['object', /^if a:\n    b\n$/]
] as const)('what a portable surface built on %s storage', (nodeStorage, afterwards) => {
	const rendered = (render: () => { toString(): string }): string => {
		try {
			return render().toString();
		} catch (cause) {
			return (cause as Error).message;
		}
	};

	it('is held until it is released', async () => {
		using engine = await createEngine(python, { api: 'portable', nodeStorage });
		const node = engine.build.statement.if(IF as never);
		expect(engine.render(node).toString()).toBe(SOURCE);
		engine.release(node);
		expect(rendered(() => engine.render(node))).toMatch(afterwards);
	});

	it('is released with the scope it was built in, and stays where it was built outside it', async () => {
		using engine = await createEngine(python, { api: 'portable', nodeStorage });
		const held = engine.build.statement.if(IF as never);
		const dropped = (() => {
			using _scope = engine.scope();
			return engine.build.statement.if(IF as never);
		})();
		expect(rendered(() => engine.render(dropped))).toMatch(afterwards);
		expect(engine.render(held).toString()).toBe(SOURCE);
	});
});

describe('the options of a portable surface', () => {
	it('renders with the options it was made with', async () => {
		using engine = await createEngine(python, { api: 'portable', render: { layout: { indent: '\t' } } });
		expect(engine.render(engine.build.statement.if(IF as never)).toString()).toBe('if a:\n\tb\n');
	});

	it("hands a parse hook the low-level root and a render hook the low-level node, as every engine's hooks see them", async () => {
		const seen: number[] = [];
		using engine = await createEngine(python, {
			api: 'portable',
			intercept: [
				{
					parse: (_, next) => {
						const root = next();
						seen.push(root.$type);
						return root;
					},
					render: ({ node }, next) => {
						seen.push(typeof node === 'number' ? node : node.$type);
						return next();
					}
				}
			]
		});
		const file = engine.parse(SOURCE);
		expect(file).toMatchObject({ $path: 'file' });
		engine.render(engine.build.file(file)).toString();
		expect(seen).toEqual([python.kinds.Module, python.kinds.Module]);
	});

	it('refuses to parse once it is disposed', async () => {
		const engine = await createEngine(python, { api: 'portable' });
		engine.dispose();
		expect(() => engine.parse(SOURCE)).toThrow();
	});
});
