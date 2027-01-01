import { createEngine } from '@sittir/common';
import { allGrammars, readPortableTable } from '@sittir/codegen/grammars';
import { portableOn } from '@sittir/common/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isPlacingBuilds } from '../../../common/src/engine-scope.ts';
import { languageByName } from '../../src/languages.ts';
import { createPortableNativeEngine, loadLanguageForGrammar, treeParser } from '../../src/validate/common.ts';

interface Engine extends Disposable {
	parse(source: string): object;
	build: { file(structure: object): unknown };
	render(node: unknown): unknown;
}

const SOURCES: Record<string, readonly string[]> = {
	typescript: [
		'function f(a: number) {\n  return a + g(a, [a, 1], { k: a });\n}\n',
		'const x = a ? b : c, y = !x;\nif (x) {\n  y = x;\n} else {\n  throw x;\n}\n',
		'class C {\n  a = 1;\n  m() {\n    for (const a of b) {\n      a++;\n    }\n  }\n}\n',
		'if (a) {\n  b();\n} else if (c) {\n  d();\n} else {\n  e();\n}\n',
		'switch (a) {\n  case 1:\n    b();\n    break;\n  default:\n    c();\n}\n',
		'try {\n  a();\n} catch (e) {\n  b(e);\n} finally {\n  c();\n}\n'
	],
	go: [
		'package p\n\nfunc f(a int) int {\n\tx := g(a, 1)\n\tif x > 0 {\n\t\treturn x + a\n\t}\n\treturn a\n}\n',
		'package p\n\ntype T struct {\n\tA int\n\tB []int\n}\n\nfunc g() {\n\tfor i := 0; i < 3; i++ {\n\t\th(T{A: i, B: []int{1}})\n\t}\n}\n',
		'package p\n\nfunc f(a int) {\n\tif a > 0 {\n\t\tg()\n\t} else if a < 0 {\n\t\th()\n\t} else {\n\t\ti()\n\t}\n}\n',
		'package p\n\nfunc f(a int) {\n\tswitch a {\n\tcase 1, 2:\n\t\tg(a)\n\tdefault:\n\t\th()\n\t}\n}\n'
	],
	python: [
		'def f(a):\n    x = g(a, [a, 1], {"k": a})\n    if x > 0:\n        return x + a\n    raise a\n',
		'if a:\n    b()\nelif c:\n    d()\nelse:\n    e()\n',
		'with open(a) as f:\n    b(f)\n',
		'try:\n    a()\nexcept E as e:\n    b(e)\nelse:\n    c()\nfinally:\n    d()\n'
	]
};

const TARGETS = ['typescript', 'go', 'python'] as const;

const engines = new Map<string, Engine>();
const parsers = new Map<string, ReturnType<typeof treeParser>>();

beforeAll(async () => {
	for (const grammar of TARGETS) {
		engines.set(grammar, (await createPortableNativeEngine(grammar)) as unknown as Engine);
		parsers.set(grammar, treeParser(await loadLanguageForGrammar(grammar)));
	}
});

afterAll(() => {
	engines.forEach((engine) => engine[Symbol.dispose]());
	parsers.forEach((parser) => parser[Symbol.dispose]());
});

const errs = (grammar: string, source: string): boolean => {
	using tree = parsers.get(grammar)!.parse(source);
	return tree.root.hasError;
};

const uncommented = (structure: unknown): object => JSON.parse(JSON.stringify(structure, (key, value: unknown) => (key === '$trivia' ? undefined : value))) as object;

const asLineComments = (structure: unknown): object =>
	JSON.parse(
		JSON.stringify(structure, (_, value: unknown) =>
			typeof value === 'object' && value !== null && (value as { $path?: unknown }).$path === 'comment.block' ? { $path: 'comment.line', $value: ' n' } : value
		)
	) as object;

const written = (to: string, structure: object): string => String(engines.get(to)!.render(engines.get(to)!.build.file(structure)));

const meaning = (grammar: string, source: string): string => written(grammar, uncommented(engines.get(grammar)!.parse(source)));

const attempted = <T>(run: () => T): { readonly value: T } | undefined => {
	try {
		return { value: run() };
	} catch {
		return undefined;
	}
};

const gapsOf = (source: string): readonly number[] => [...source.matchAll(/(?<=[\s([{,.:=!+<>-])(?=\S)|(?<=\S)(?=[\s)\]},;])/g)].map((found) => found.index);

function commentedSources(from: string): readonly string[] {
	return SOURCES[from]!.flatMap((source) =>
		from === 'python'
			? [...source.matchAll(/$/gm)].filter((end) => end.index < source.length).map((end) => `${source.slice(0, end.index)}  # n${source.slice(end.index)}`)
			: gapsOf(source).map((at) => `${source.slice(0, at)}/* n */${source.slice(at)}`)
	).filter((source) => !errs(from, source));
}

describe.each(TARGETS)('a line comment that a structure carries, built into %s', (to) => {
	it.each(Object.keys(SOURCES))('leaves the code of a %s source meaning what it did', (from) => {
		const broken: string[] = [];
		let judged = 0;
		for (const source of commentedSources(from)) {
			const read = attempted(() => engines.get(from)!.parse(source))?.value;
			if (read === undefined || !JSON.stringify(read).includes('$trivia')) continue;
			const bare = attempted(() => written(to, uncommented(read)))?.value;
			if (bare === undefined || errs(to, bare)) continue;
			const out = attempted(() => written(to, asLineComments(read)));
			if (out === undefined) continue;
			judged++;
			const same = !errs(to, out.value) && attempted(() => meaning(to, out.value))?.value === bare;
			if (!same) broken.push(`${JSON.stringify(source)} => ${JSON.stringify(out.value)}`);
		}
		if (from === to) expect(judged).toBeGreaterThan(0);
		expect(broken.slice(0, 3), `${broken.length} of ${judged} built sources changed`).toEqual([]);
	});
});

interface Built {
	$update(edit: (draft: { $trivia: { leading: unknown[] } }) => void): unknown;
}

interface Editable<Draft> {
	$update(edit: (draft: Draft, build: { statement: { return(structure: object): unknown; if(structure: object): unknown } }) => void): void;
}

type Drafted = { body: unknown[] & { statements: unknown[]; block: unknown[] } };

const statementsOf = {
	typescript: (draft: Drafted) => draft.body.statements,
	go: (draft: Drafted) => draft.body,
	python: (draft: Drafted) => draft.body.block
};

interface Builders {
	build: {
		file(structure: object): unknown;
		declaration: { function(structure: object): Editable<Drafted> };
		expression: { call(structure: object): Built };
		statement: { return(structure: object): unknown };
	};
	render(node: unknown): unknown;
}

const line = { $path: 'comment.line', $value: ' n' };
const named = (name: string, trivia?: object) => ({ $path: 'identifier.simple', $value: name, ...(trivia && { $trivia: trivia }) });
const added = (left: unknown, right: unknown) => ({ $path: 'expression.binary.arithmetic.add', left, right });
const returning = (expression: unknown, trivia?: object, grammar = 'typescript') => ({ $path: 'statement.return', ...(grammar === 'go' ? { values: [expression] } : { expression }), ...(trivia && { $trivia: trivia }) });
const functionOf = (statements: readonly unknown[]) => ({ $path: 'file', statements: [{ $path: 'declaration.function', name: 'f', parameters: [], statements }] });

const frozen = <T>(value: T): T => {
	if (typeof value !== 'object' || value === null) return value;
	Object.values(value).forEach(frozen);
	return Object.freeze(value);
};

const engineIn = async (grammar: string, nodeStorage: 'arena' | 'object'): Promise<Builders & Disposable> =>
	(await createEngine(await languageByName(grammar), { api: 'portable' as 'strict', nodeStorage })) as unknown as Builders & Disposable;

describe("a language's portable builds carry the mark that places comments", () => {
	it.each(allGrammars())('in %s, exactly where its build table has slot layouts', async (grammar) => {
		const { portableModules } = await (await languageByName(grammar)).load();
		const marked = portableModules !== undefined && isPlacingBuilds(await portableModules.build());
		expect(marked).toBe(portableModules !== undefined && readPortableTable(grammar)!.slotLayouts !== undefined);
	});
});

describe.each(['arena', 'object'] as const)('where a carried line comment moves, in %s storage', (nodeStorage) => {
	it.each(['typescript', 'go', 'python'] as const)('in %s, goes above the statement that holds its place, and the structure given stays as it was', async (grammar) => {
		using engine = await engineIn(grammar, nodeStorage);
		const structure = frozen(functionOf([returning(added('a', named('b', { leading: [line] })), undefined, grammar)]));
		const expected = { typescript: 'function f() {\n  // n\n  return a + b;\n}\n', go: 'func f() {\n\t// n\n\treturn a + b\n}\n', python: 'def f():\n    # n\n    return a + b\n' }[grammar];
		expect(String(engine.build.file(structure))).toBe(expected);
		expect(JSON.stringify(structure)).toContain(JSON.stringify(named('b', { leading: [line] })));
	});

	it.each(['typescript', 'go', 'python'] as const)('in %s, a builder in an edit callback places a comment as the same builder outside it does', async (grammar) => {
		using engine = await engineIn(grammar, nodeStorage);
		const first = returning(named('a'), undefined, grammar);
		const commented = returning(added('a', named('b', { leading: [line] })), undefined, grammar);
		const kind = grammar === 'python' ? 'if' : 'return';
		const pushed = kind === 'if' ? { $path: 'statement.if', condition: 'c', statements: [commented] } : commented;
		const edited = engine.build.declaration.function({ name: 'f', parameters: [], statements: [first] });
		edited.$update((draft, build) => {
			statementsOf[grammar](draft).push(build.statement[kind](pushed));
		});
		const direct = engine.build.declaration.function({ name: 'f', parameters: [], statements: [first, pushed] });
		expect(String(edited)).toBe(String(direct));
		expect(String(direct)).toMatch(/(\/\/|#) n\n\s*return a \+ b/);
	});

	it('places a comment where the portable builds stand on a direct engine, as the validators put them', async () => {
		using engine = await createEngine(await languageByName('typescript'), { api: 'strict', nodeStorage });
		const portable = await portableOn(engine);
		expect(String(engine.render(portable.build(returning(added('a', named('b', { leading: [line] })))) as never))).toBe('// n\nreturn a + b;');
	});

	it('stays on a statement it already ends', async () => {
		using engine = await engineIn('typescript', nodeStorage);
		expect(String(engine.build.statement.return(returning('a', { trailing: [line] })))).toBe('return a; // n\n');
	});

	it('reads a structure with a shortened or a left-out path as the one with the full path', async () => {
		using engine = await engineIn('typescript', nodeStorage);
		const switching = (value: object, clause: object, returned: object) => ({ $path: 'file', statements: [{ $path: 'statement.switch', value, cases: [{ ...clause, labels: ['a'], statements: [returned] }] }] });
		const right = named('b', { leading: [line] });
		const short = switching({ expression: 'x' }, {}, { $path: 'return', expression: { $path: 'arithmetic.add', left: 'a', right } });
		const full = switching({ $path: 'expression.parenthesized', expression: 'x' }, { $path: 'clause.case.switch' }, returning(added('a', right)));
		const plain = switching({ $path: 'expression.parenthesized', expression: 'x' }, { $path: 'clause.case.switch' }, returning(added('a', named('b')), { leading: [line] }));
		expect(String(engine.build.file(full))).toBe(String(engine.build.file(plain)));
		expect(String(engine.build.file(short))).toBe(String(engine.build.file(plain)));
	});

	it('leaves a child the caller built as usable as a build without the comment does', async () => {
		using engine = await engineIn('typescript', nodeStorage);
		const built = (comment: object | undefined) => {
			const child = engine.build.expression.call({ callee: 'g', arguments: ['a'] });
			const parent = engine.build.statement.return(returning(added(child, named('b', comment))));
			const updated = child.$update((draft) => {
				draft.$trivia.leading.push('/* x */');
			});
			return { child: String(updated), parent: String(parent) };
		};
		const bare = built(undefined);
		const commented = built({ leading: [line] });
		expect(commented.child).toBe(bare.child);
		expect(commented.parent).toBe(`// n\n${bare.parent}`);
	});

	it.fails("keeps the comment that ends a returned value's line at the end of that line (not yet: it goes above the statement)", async () => {
		using engine = await engineIn('python', nodeStorage);
		expect(String(engine.build.statement.return(returning(named('a', { trailing: [line] }))))).toBe('return a # n');
	});

	it.fails('moves the comment of a value built before the statement that holds it (not yet: it stays with the value)', async () => {
		using engine = await engineIn('typescript', nodeStorage);
		const call = engine.build.expression.call({ callee: 'g', arguments: [], $trivia: { leading: [line] } });
		expect(String(engine.build.statement.return(returning(call)))).toBe('// n\nreturn g();');
	});
});
