import { createEngine } from '@sittir/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
		'class C {\n  a = 1;\n  m() {\n    for (const a of b) {\n      a++;\n    }\n  }\n}\n'
	],
	go: [
		'package p\n\nfunc f(a int) int {\n\tx := g(a, 1)\n\tif x > 0 {\n\t\treturn x + a\n\t}\n\treturn a\n}\n',
		'package p\n\ntype T struct {\n\tA int\n\tB []int\n}\n\nfunc g() {\n\tfor i := 0; i < 3; i++ {\n\t\th(T{A: i, B: []int{1}})\n\t}\n}\n'
	],
	python: ['def f(a):\n    x = g(a, [a, 1], {"k": a})\n    if x > 0:\n        return x + a\n    raise a\n']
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

interface Builders {
	build: {
		file(structure: object): unknown;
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

describe.each(['arena', 'object'] as const)('where a carried line comment moves, in %s storage', (nodeStorage) => {
	it.each(['typescript', 'go', 'python'] as const)('in %s, goes above the statement that holds its place, and the structure given stays as it was', async (grammar) => {
		using engine = await engineIn(grammar, nodeStorage);
		const structure = frozen(functionOf([returning(added('a', named('b', { leading: [line] })), undefined, grammar)]));
		const expected = { typescript: 'function f() {\n  // n\n  return a + b;\n}\n', go: 'func f() {\n\t// n\n\treturn a + b\n}\n', python: 'def f():\n    # n\n    return a + b\n' }[grammar];
		expect(String(engine.build.file(structure))).toBe(expected);
		expect(JSON.stringify(structure)).toContain(JSON.stringify(named('b', { leading: [line] })));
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

	it.fails('keeps a trailing comment of a returned value at the end of its line: a known narrowing, issue 1835', async () => {
		using engine = await engineIn('python', nodeStorage);
		expect(String(engine.build.statement.return(returning(named('a', { trailing: [line] }))))).toBe('return a # n');
	});

	it.fails('moves a comment of a value that was built on its own: a known limit, issue 1835', async () => {
		using engine = await engineIn('typescript', nodeStorage);
		const call = engine.build.expression.call({ callee: 'g', arguments: [], $trivia: { leading: [line] } });
		expect(String(engine.build.statement.return(returning(call)))).toBe('// n\nreturn g();');
	});
});
