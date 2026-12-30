import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { languageByName } from '../../src/languages.ts';

interface Built {
	readonly $trivia: { with(sides: { readonly leading: readonly string[] }): Built };
}

interface Engine extends Disposable {
	readonly build: { file(structure: object): Built; readonly declaration: { readonly type: { class(structure: object): Built } } };
	parse(source: string): { readonly statements: readonly unknown[] };
	project(node: Built): unknown;
	render(node: Built): { toString(): string };
}

const line = (text: string) => ({ $path: 'comment.line', $value: text });

describe('a portable read of TypeScript carries comments in $trivia', () => {
	let engine: Engine;
	beforeAll(async () => {
		engine = (await createEngine(await languageByName('typescript'), { api: 'portable' as 'strict' })) as unknown as Engine;
	});
	afterAll(() => engine[Symbol.dispose]());

	const statement = (source: string): unknown => engine.parse(source).statements[0];

	it('puts a comment before a declaration on its leading side', () => {
		expect(statement('// a\nclass C {}\n')).toMatchObject({ $path: 'declaration.type.class', $trivia: { leading: [line(' a')] } });
	});

	it('gives a member wrapped by a kind with no path what that wrapper leads and trails', () => {
		expect(statement('class C {\n  /** doc */\n  a: string; // tail\n}\n')).toMatchObject({
			members: [{ $path: 'declaration.member.field', $trivia: { leading: [{ $path: 'comment.block.doc' }], trailing: [line(' tail')] } }]
		});
	});

	it("puts an empty body's comment on the function that holds the body's statements", () => {
		expect(statement('function f() {\n  // only\n}\n')).toMatchObject({ $path: 'declaration.function', statements: [], $trivia: { inner: [line(' only')] } });
	});

	it('reads a bare value that has a comment in its long form, and leaves the others bare', () => {
		expect(statement('f(a, /* two */ b);\n')).toMatchObject({
			arguments: ['a', { $path: 'identifier', $value: 'b', $trivia: { leading: [{ $path: 'comment.block', $value: ' two ' }] } }]
		});
	});

	it('gives the structure that holds a bare token the comment beside it', () => {
		expect(statement('let x: /* t */ string = y;\n')).toMatchObject({
			declarators: [{ $trivia: { leading: [{ $path: 'comment.block', $value: ' t ' }] } }]
		});
	});

	it('reads the comments of a node it built, not only of one it parsed', () => {
		const built = engine.build.declaration.type.class({ $path: 'declaration.type.class', name: 'C', members: [] });
		expect(engine.project(built.$trivia.with({ leading: ['// made'] }))).toMatchObject({ $trivia: { leading: [line(' made')] } });
	});

	it('gives a structure without comments no $trivia', () => {
		expect(JSON.stringify(engine.parse('class C {\n  a: string;\n}\nfunction f() {\n\n}\n'))).not.toContain('$trivia');
	});
});

describe('a portable build writes the comments a structure carries', () => {
	let typescript: Engine;
	let python: Engine;
	beforeAll(async () => {
		typescript = (await createEngine(await languageByName('typescript'), { api: 'portable' as 'strict' })) as unknown as Engine;
		python = (await createEngine(await languageByName('python'), { api: 'portable' as 'strict' })) as unknown as Engine;
	});
	afterAll(() => {
		typescript[Symbol.dispose]();
		python[Symbol.dispose]();
	});

	it.each([
		'// a\nclass C {}\n',
		'class C {\n  /** doc */\n  a: string; // tail\n}\n',
		'function f() {\n  // only\n}\n',
		'f(a, /* two */ b);\n',
		'// top\nconst x = 1; // one\n'
	])('reads %j back from what it built', (source) => {
		const read = typescript.parse(source);
		const written = String(typescript.render(typescript.build.file(read)));
		expect(typescript.parse(written)).toEqual(read);
	});

	it('keeps a comment that stood where the built node has no place for it', () => {
		const written = String(typescript.render(typescript.build.file(typescript.parse('let x: /* t */ string = y;\n'))));
		expect(written).toContain('/* t */');
	});

	it('writes another language\'s block comment as one line comment a line', () => {
		const built = python.build.file({
			$path: 'file',
			statements: [{ $path: 'expression.call', callee: 'f', arguments: [], $trivia: { leading: [{ $path: 'comment.block.doc', $value: ' a\n b ' }] } }]
		});
		expect(String(python.render(built))).toBe('# a\n# b \nf()\n');
	});
});

describe.each(['arena', 'object'] as const)('a portable read of a parsed node edited since, in %s storage', (nodeStorage) => {
	interface Node {
		$update(change: (draft: { readonly $trivia: { with(sides: { readonly leading: readonly string[] }): void }; readonly statements: unknown[] }) => void): void;
		readonly $trivia: { with(sides: { readonly leading: readonly string[] }): Node };
		$query(): { readonly $descendants: { ofType(kind: number): { at(index: number): Node } } };
		statements(): readonly Node[];
	}
	interface Direct extends Disposable {
		readonly kinds: Readonly<Record<string, number>>;
		parse(source: string): Node;
	}
	let direct: Direct;
	let portable: Engine;
	beforeAll(async () => {
		const typescript = await languageByName('typescript');
		direct = (await createEngine(typescript, { nodeStorage })) as unknown as Direct;
		portable = (await createEngine(typescript, { api: 'portable' as 'strict', nodeStorage })) as unknown as Engine;
	});
	afterAll(() => {
		portable[Symbol.dispose]();
		direct[Symbol.dispose]();
	});

	const source = 'function f() {\n  a();\n}\n';
	const added = { leading: [{ $path: 'comment.line', $value: ' added' }] };

	it('finds a comment added to one of its descendants', () => {
		const file = direct.parse(source);
		const inside = file.$query().$descendants.ofType(direct.kinds['ExpressionStatement']!).at(0);
		inside.$update((draft) => void draft.$trivia.with({ leading: ['// added'] }));
		expect(portable.project(file as unknown as Built)).toMatchObject({ statements: [{ statements: [{ $trivia: added }] }] });
	});

	it('finds a comment on a node of another tree pushed into it', () => {
		const file = direct.parse(source);
		const other = direct.parse('// added\nb();\n').statements()[0]!;
		file.$update((draft) => void draft.statements.push(other));
		expect(portable.project(file as unknown as Built)).toMatchObject({ statements: [{}, { $trivia: added }] });
	});

	it('finds a comment on the copy an edit of it returns', () => {
		const statement = direct.parse(source).statements()[0]!;
		expect(portable.project(statement.$trivia.with({ leading: ['// added'] }) as unknown as Built)).toMatchObject({ $trivia: added });
	});
});
