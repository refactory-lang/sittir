import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { languageByName } from '../../src/languages.ts';

type Structure = Record<string, any>;

interface Built {
	$update(callback: (draft: any) => void): void;
}

interface Engine extends Disposable {
	readonly build: { file(structure: object): Built };
	parse(source: string): Structure;
	render(node: Built): { toString(): string };
}

const GRAMMARS = ['typescript', 'rust', 'java', 'csharp', 'go', 'python'] as const;

const block = (text: string) => ({ $path: 'comment.block', $value: text });
const line = (text: string) => ({ $path: 'comment.line', $value: text });
const C = { leading: [block(' c ')] };

const found = (value: unknown, path: string): readonly Structure[] => {
	if (Array.isArray(value)) return value.flatMap((item) => found(item, path));
	if (typeof value !== 'object' || value === null) return [];
	const own = (value as Structure).$path === path ? [value as Structure] : [];
	return [...own, ...Object.entries(value).flatMap(([key, held]) => (key === '$trivia' ? [] : found(held, path)))];
};

describe.each(['arena', 'object'] as const)('a word is a structure that carries its comment, in %s storage', (nodeStorage) => {
	const engines = new Map<string, Engine>();
	beforeAll(async () => {
		for (const grammar of GRAMMARS) engines.set(grammar, (await createEngine(await languageByName(grammar), { api: 'portable' as 'strict', nodeStorage })) as unknown as Engine);
	});
	afterAll(() => engines.forEach((engine) => engine[Symbol.dispose]()));

	const engineFor = (grammar: string): Engine => engines.get(grammar)!;
	const written = (grammar: string, structure: Structure): string => {
		const engine = engineFor(grammar);
		return String(engine.render(engine.build.file(structure)));
	};

	it.each([
		['typescript', 'f(a, /* c */ null);\n', [{ $path: 'literal.null', $trivia: C }]],
		['typescript', 'f(a, /* c */ true, this);\n', [{ $path: 'literal.boolean.true', $value: true, $trivia: C }, { $path: 'identifier.receiver' }]],
		['typescript', 'f(/* c */ this);\nlet x: /* c */ string;\n', [{ $path: 'identifier.receiver', $trivia: C }, { $path: 'type.primitive.string', $trivia: C }]],
		['typescript', 'f(this);\nlet x: string;\nx = new.target;\n', [{ $path: 'identifier.receiver' }, { $path: 'type.primitive.string' }, { $path: 'expression.meta', $value: 'new.target' }]],
		['typescript', 'class A {\n  m(): this {\n    return this;\n  }\n}\n', [{ $path: 'type.receiver' }, { $path: 'identifier.receiver' }]],
		[
			'rust',
			'fn f(a: /* c */ i8) -> /* c */ () {\n    g(/* c */ true);\n}\n',
			[
				{ $path: 'literal.boolean.true', $value: true, $trivia: C },
				{ $path: 'type.primitive.integral.int8', $trivia: C },
				{ $path: 'type.expression.unit', $trivia: C }
			]
		],
		['rust', 'fn f(g: fn(/* c */ i32), h: fn(bool)) {}\n', [{ $path: 'type.primitive.integral.int32', $trivia: C }, { $path: 'type.primitive.boolean' }]],
		['java', 'class A {\n    Object c = /* c */ null;\n}\n', [{ $path: 'literal.null', $trivia: C }]],
		['csharp', 'class A\n{\n    void f()\n    {\n        F(a, /* c */ null);\n    }\n}\n', [{ $path: 'literal.null', $trivia: C }]],
		['go', 'package p\n\nvar x = []any{a, /* c */ true}\n', [{ $path: 'literal.boolean.true', $value: true, $trivia: C }]],
		['python', 'if x:\n    break # c\nelse:\n    g()\n', [{ $path: 'statement.break', $trivia: { trailing: [line(' c')] } }]],
		['python', 'def f():\n    # d\n    pass\n', [{ $path: 'statement.empty', $trivia: { leading: [line(' d')] } }]]
	])('reads and builds back the words of %s %j', (grammar, source, words) => {
		const read = engineFor(grammar).parse(source);
		for (const word of words) expect(found(read, word.$path)).toContainEqual(word);
		expect(written(grammar, read)).toBe(source);
	});

	it('keeps a comment between two modifiers on the field, where no word is beside it', () => {
		const read = engineFor('java').parse('class A {\n    private /* c */ static int b;\n}\n');
		expect(found(read, 'declaration.member.field.private')).toMatchObject([{ $trivia: { inner: [block(' c ')] } }]);
	});

	it("writes another language's word as the target spells it", () => {
		const type = engineFor('typescript').parse('let x: string;\n').statements[0].declarators[0].type;
		const rust = engineFor('rust').parse('fn f(x: u8) {}\n');
		rust.statements[0].parameters[0].type = type;
		expect(written('rust', rust)).toBe('fn f(x: str) {}\n');
	});

	it.each([
		['typescript', 'f(a, null);\n', (file: Structure) => file.statements[0].arguments, 1, { $path: 'literal.null', $trivia: C }],
		['typescript', 'f(this);\n', (file: Structure) => file.statements[0].arguments, 0, { $path: 'identifier.receiver', $trivia: C }],
		['rust', 'fn f() {\n    g(true);\n}\n', (file: Structure) => file.statements[0].statements[0].arguments, 0, { $path: 'literal.boolean.true', $value: true, $trivia: C }],
		['python', 'while x:\n    pass\n', (file: Structure) => file.statements[0].statements, 0, { $path: 'statement.break', $trivia: { trailing: [line(' c')] } }]
	])('reads a built commented word of %s %j as it was given', (grammar, source, slotOf, at, word) => {
		const file = engineFor(grammar).parse(source);
		slotOf(file)[at] = word;
		expect(slotOf(engineFor(grammar).parse(written(grammar, file)))[at]).toEqual(word);
	});

	const TWO = '[/* a */ null, /* b */ true];\n';

	it.each([
		['reversed', (items: any) => items.reverse(), '[/* b */ true, /* a */ null];\n'],
		['with the first removed', (items: any) => items.splice(0, 1), '[/* b */ true];\n'],
		['with the second removed', (items: any) => items.splice(1, 1), '[/* a */ null];\n']
	])('moves each comment with its word in a list %s by an edit', (_, edit, after) => {
		const engine = engineFor('typescript');
		const built = engine.build.file(engine.parse(TWO));
		expect(String(engine.render(built))).toBe(TWO);
		built.$update((draft) => edit(draft.statements[0].expression.elements));
		expect(String(engine.render(built))).toBe(after);
	});

	it.each([
		['java', (build: any, word: unknown) => build.expression.member({ $path: 'expression.member', object: word, property: 'x' }), 'super', { $path: 'identifier.super' }],
		['rust', (build: any, word: unknown) => build.expression.call({ $path: 'expression.call', callee: word, arguments: [] }), 'self', { $path: 'identifier.receiver' }],
		['go', (build: any, word: unknown) => build.expression.call({ $path: 'expression.call', callee: 'f', arguments: [word] }), 'string', { $path: 'type.primitive.string' }]
	])('builds %s from the structure of a word a slot takes only as text, as from its text', (grammar, make, text, word) => {
		const engine = engineFor(grammar);
		const build = engine.build as any;
		const plain = String(engine.render(make(build, text)));
		expect(plain).toContain(text);
		expect(String(engine.render(make(build, word)))).toBe(plain);
		expect(String(engine.render(make(build, { ...word, $trivia: C })))).toBe(plain.replace(text, `/* c */ ${text}`));
	});

	it.each([
		['before', 'case int // c\n            [] a -> {}', [{ $path: 'type.primitive.integral.int32', $trivia: { trailing: [line(' c')] } }]],
		['after', 'case int[ // c\n            ] a -> {}', [{ $path: 'type.primitive.integral.int32' }]]
	])('gives a word a comment written %s a token that follows it only when none stands between', (_, label, words) => {
		const source = `class A {\n    void f() {\n        switch (c) {\n            ${label}\n        }\n    }\n}\n`;
		const read = engineFor('java').parse(source);
		expect(found(read, 'type.primitive.integral.int32')).toEqual(words);
		expect(written('java', read)).toContain('// c');
	});

	it('keeps the comment of one word structure in both places it is used', () => {
		const file = engineFor('typescript').parse('f(a, b);\n');
		const word = { $path: 'literal.null', $trivia: C };
		file.statements[0].arguments = [word, word];
		expect(written('typescript', file)).toBe('f(/* c */ null, /* c */ null);\n');
		expect(written('typescript', file)).toBe('f(/* c */ null, /* c */ null);\n');
	});
});
