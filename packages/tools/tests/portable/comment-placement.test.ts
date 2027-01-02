import { createEngine } from '@semmetree/common';
import { allGrammars, readPortableTable } from '@semmetree/codegen/grammars';
import { portableOn } from '@semmetree/common/testing';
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
		'try {\n  a();\n} catch (e) {\n  b(e);\n} finally {\n  c();\n}\n',
		'f(a++, [b, c.d], (e + g) * h, i < j, k[l], () => m);\n',
		'function* f() {\n  return [yield x];\n}\n',
		'declare class C {\n  a: number;\n}\n'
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
		'try:\n    a()\nexcept E as e:\n    b(e)\nelse:\n    c()\nfinally:\n    d()\n',
		'a = b if c else d\ndict((e, g) for e, g in h)\n',
		'with (open(a) as b,\n      open(c) as d):\n    pass\n',
		'def f():\n    yield from x\n'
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

const within = (structure: unknown, matches: (node: Record<string, unknown>) => boolean, change: (node: Record<string, unknown>) => unknown): unknown => {
	if (Array.isArray(structure)) return structure.map((each) => within(each, matches, change));
	if (typeof structure !== 'object' || structure === null) return structure;
	const node = structure as Record<string, unknown>;
	if (matches(node)) return change(node);
	return Object.fromEntries(Object.entries(node).map(([key, member]) => [key, within(member, matches, change)]));
};

interface Composing {
	expression: { call(input: object): unknown; binary: { arithmetic: { add(input: object): unknown } } };
	statement: { return(input: object): unknown };
}

describe('a comment whose written form, side or place differs from what the structure gives', () => {
	const rebuilt = (grammar: string, source: string, change: (structure: unknown) => unknown = (structure) => structure): { out: string; same: boolean } => {
		const read = engines.get(grammar)!.parse(source);
		const out = written(grammar, change(read) as object);
		return { out, same: !errs(grammar, out) && meaning(grammar, out) === written(grammar, uncommented(read)) };
	};
	const comment = ($path: string, $value = ' n ') => ({ $path, $value });

	it('moves a doc comment that go writes as a line comment', () => {
		const { out, same } = rebuilt('go', 'package p\n\nfunc f() {\n\tx := a + b\n}\n', (read) =>
			within(
				read,
				(node) => node.left === 'a',
				(node) => ({ ...node, left: { $path: 'identifier.simple', $value: 'a', $trivia: { trailing: [comment('comment.block.doc')] } } })
			)
		);
		expect(same, out).toBe(true);
	});

	it('moves an inner comment that typescript writes in front of a value with no place for it', () => {
		const { out, same } = rebuilt('typescript', 'function f() {\n  return "s";\n}\n', (read) =>
			within(
				read,
				(node) => String(node.$path).startsWith('literal.string'),
				(node) => ({ ...node, $trivia: { inner: [comment('comment.line', ' n')] } })
			)
		);
		expect(same, out).toBe(true);
	});

	const onSum = (trivia: object, statement?: object) =>
		rebuilt('typescript', 'function f() {\n  return a + b;\n}\n', (read) =>
			within(
				read,
				(node) => node.$path === 'statement.return',
				(node) => ({
					...node,
					expression: within(
						node.expression,
						(each) => each.left === 'a',
						(each) => ({ ...each, left: { $path: 'identifier.simple', $value: 'a', $trivia: trivia } })
					),
					...(statement && { $trivia: statement })
				})
			)
		).out;

	it('moves in front of a value only up to the last comment that ends its line', () => {
		expect(onSum({ leading: [comment('comment.line', ' n'), comment('comment.block.doc', ' @type {T} ')] })).toContain('// n\n  return /** @type {T} */ a + b;');
	});

	it('moves behind a value the whole side, in its order', () => {
		expect(onSum({ trailing: [comment('comment.block', ' p '), comment('comment.line', ' n')] })).toContain('/* p */ // n\n  return a + b;');
	});

	it('leaves a doc line that typescript writes as a block where it is, and a plain comment still parts two of them', () => {
		const three = [comment('comment.line.doc', ' d1'), comment('comment.block', ' p '), comment('comment.line.doc', ' d2')];
		expect(onSum({ leading: three })).toContain('return /** d1 */ /* p */ /** d2 */ a + b;');
	});

	it('keeps a moved doc comment apart from the doc line its statement already has', () => {
		const out = onSum({ leading: [comment('comment.line.doc', ' d2\n e')] }, { leading: [comment('comment.line.doc', ' d1')] });
		expect(out).toContain('/** d1 */ /**\n');
		expect(out).toMatch(/d2\n \* e\n \*\/ return a \+ b;/);
	});

	it.each(['arena', 'object'] as const)('leaves a built block comment in front of the value, and moves one of several lines, in %s storage', async (nodeStorage) => {
		using engine = await engineIn('typescript', nodeStorage);
		const built = (value: string) => String(engine.build.statement.return(returning(added(named('a', { leading: [engine.build.comment.block(comment('comment.block', value))] }), 'b'))));
		expect(built(' n ')).toBe('return /* n */ a + b;');
		for (const lineEnd of ['\n', '\r', '\u2028', '\u2029']) expect(built(` m${lineEnd} n `)).toBe(`/* m${lineEnd} n */ return a + b;`);
	});

	it.each(['with (open(a) as b,  # c\n      open(d) as e):\n    pass\n', 'with (open(a) as b,\n      # c\n      open(d) as e):\n    pass\n'])(
		'ends the line of a python statement whose brackets it does not write back with its comment, in %j',
		(source) => {
			expect(rebuilt('python', source).out).toBe('with open(a) as b, open(d) as e: # c\n    pass\n');
		}
	);

	it.each([
		['python', 'def f():\n    yield from x\n', 'expression.yield.delegate', 'expression', 'leading', '    yield from x # n\n'],
		['typescript', 'function* f() {\n  return [yield x];\n}\n', 'expression.yield', 'expression', 'leading', '  // n\n  return [yield x];\n'],
		['typescript', 'g(x++);\n', 'expression.update.increment', 'argument', 'trailing', '// n\ng(x++);\n']
	])('writes a comment %s takes no line end behind where the line can end, in %j', (grammar, source, path, slot, side, expected) => {
		const operand = { $path: 'identifier.simple', $value: 'x', $trivia: { [side]: [comment('comment.line', ' n')] } };
		const { out } = rebuilt(grammar, source, (read) =>
			within(
				read,
				(node) => node.$path === path,
				(node) => ({ ...node, [slot]: operand })
			)
		);
		expect(out).toContain(expected);
	});

	it.each([
		['python', 'a = b if c else d\n', (node: Record<string, unknown>) => node.$path === 'expression.conditional', 'alternative', 'd', 'leading', 'a = b if c else d # n\n'],
		['python', 'dict((a, b) for a, b in d)\n', (node: Record<string, unknown>) => node.$path === 'expression.call', 'arguments', undefined, 'leading', 'dict((a, b) for a, b in d) # n\n'],
		['typescript', 'declare class Foo {\n  bar: number;\n}\n', (node: Record<string, unknown>) => node.$path === 'file', 'statements', undefined, 'inner', '// n\ndeclare class Foo {\n'],
		['typescript', 'declare interface Foo {\n  bar: number;\n}\n', (node: Record<string, unknown>) => node.$path === 'file', 'statements', undefined, 'inner', '// n\ndeclare interface Foo {\n']
	] as const)('writes a comment %s takes on no side where it stands, in %j', (grammar, source, matches, slot, value, side, expected) => {
		const trivia = { [side]: [comment('comment.line', ' n')] };
		const commented = (each: unknown): unknown => (value === undefined ? { ...(each as object), $trivia: trivia } : { $path: 'identifier.simple', $value: value, $trivia: trivia });
		const { out } = rebuilt(grammar, source, (read) =>
			within(read, matches, (node) => ({ ...node, [slot]: Array.isArray(node[slot]) ? (node[slot] as unknown[]).map(commented) : commented(node[slot]) }))
		);
		expect(out.slice(0, expected.length)).toBe(expected);
	});

	it.each([
		['a sum', (build: Composing, right: object) => build.expression.binary.arithmetic.add({ left: 'a', right }), 'return a + // n\nx;'],
		['a call with no $path', (build: Composing, right: object) => build.expression.call({ callee: 'g', arguments: [right] }), 'return g(// n\nx);']
	] as const)('leaves a comment of %s where it was written, since the value may be placed anywhere', (_, value, returned) => {
		const engine = engines.get('typescript') as unknown as { build: Composing; render(node: unknown): unknown };
		const built = value(engine.build, { $path: 'identifier.simple', $value: 'x', $trivia: { leading: [comment('comment.line', ' n')] } });
		expect(String(engine.render(engine.build.statement.return({ expression: built })))).toBe(returned);
	});

	it('leaves a comment in the empty body that takes it', () => {
		expect(rebuilt('typescript', 'async function f() {\n  // c\n}\n').out).toBe('async function f() {\n  // c\n}\n');
	});

	it.each([
		'def f():\n    # c\n    """d"""\n    return 1\n',
		'class C:\n    # c\n    """d"""\n\n    x = 1\n'
	])('leaves a comment above a python docstring where it is, in %j', (source) => {
		expect(rebuilt('python', source).out).toMatch(/:\n {4}# c\n {4}"""d"""/);
	});

	it.each(['if (a and  # c\n    b):\n    pass\n', 'x = [f(y)  # c\n     for y in z]\n', 'x = (a  # c\n     + b)\n'])('leaves a comment between the brackets of a python value there, in %j', (source) => {
		const { out, same } = rebuilt('python', source);
		expect(out).toMatch(/[([][^\n]*# c\n/);
		expect(same, out).toBe(true);
	});

	it.each(['x = f(  # type: ignore\n    a\n)\n', 'x = a.g(  # type: ignore\n    a\n)\n'])('leaves a comment inside the parentheses of a python call there, in %j', (source) => {
		expect(rebuilt('python', source).out).toMatch(/\(\s*# type: ignore\n/);
	});
});

interface Built {
	$update(edit: (draft: { $trivia: { leading: unknown[] } }) => void): unknown;
}

interface Editable<Draft> {
	$update(edit: (draft: Draft, build: { statement: { return(structure: object): unknown; if(structure: object): unknown }; comment: { line(structure: object): unknown } }) => void): void;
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
		comment: { block(structure: object): unknown };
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
	it.each(['typescript', 'go', 'python'] as const)('in %s, ends a line of the statement that holds its place, and the structure given stays as it was', async (grammar) => {
		using engine = await engineIn(grammar, nodeStorage);
		const structure = frozen(functionOf([returning(added('a', named('b', { leading: [line] })), undefined, grammar)]));
		const expected = { typescript: 'function f() {\n  // n\n  return a + b;\n}\n', go: 'func f() {\n\t// n\n\treturn a + b\n}\n', python: 'def f():\n    return a + b # n\n' }[grammar];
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
		expect(String(direct)).toMatch(grammar === 'python' ? /return a \+ b # n\n/ : /\/\/ n\n\s*return a \+ b/);
	});

	it('moves a comment the callback built, as it moves one given as a structure', async () => {
		using engine = await engineIn('typescript', nodeStorage);
		const commented = (entry: unknown) => returning(added('a', named('b', { leading: [entry] })));
		const edited = engine.build.declaration.function({ name: 'f', parameters: [], statements: [] });
		edited.$update((draft, build) => {
			statementsOf.typescript(draft).push(build.statement.return(commented(build.comment.line(line))));
		});
		const direct = engine.build.declaration.function({ name: 'f', parameters: [], statements: [commented(line)] });
		expect(String(edited)).toBe(String(direct));
		expect(String(edited)).toContain('// n\n  return a + b;');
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

	it("keeps the comment that ends a returned value's line at the end of that line, in python", async () => {
		using engine = await engineIn('python', nodeStorage);
		expect(String(engine.build.statement.return(returning(named('a', { trailing: [line] }))))).toBe('return a # n\n');
	});

	it.fails('moves the comment of a value built before the statement that holds it (not yet: it stays with the value)', async () => {
		using engine = await engineIn('typescript', nodeStorage);
		const call = engine.build.expression.call({ callee: 'g', arguments: [], $trivia: { leading: [line] } });
		expect(String(engine.build.statement.return(returning(call)))).toBe('// n\nreturn g();');
	});
});

describe.each(['arena', 'object'] as const)('a carried comment in an unusual structure, in %s storage', (nodeStorage) => {
	const block = ($value: string) => ({ $path: 'comment.block', $value });
	const returned = (trivia?: object) => ({ $path: 'statement.return', expression: 'x', ...(trivia && { $trivia: trivia }) });
	const inFile = (statement: object) => ({ $path: 'file', statements: [statement] });
	const functionWith = (statements: readonly unknown[], trivia: object) => ({ $path: 'declaration.function', name: 'g', parameters: [], statements, $trivia: trivia });

	it('moves a comment that a getter builds anew on every read', async () => {
		using engine = await engineIn('typescript', nodeStorage);
		const statement = {
			$path: 'statement.return',
			get expression() {
				return named('x', { leading: [{ ...line }] });
			}
		};
		expect(String(engine.build.file(inFile(statement)))).toBe('// n\nreturn x;\n');
	});

	it('keeps the order of the comments that no node takes when one of them moves', async () => {
		using engine = await engineIn('typescript', nodeStorage);
		const [declared] = (engine as unknown as { parse(source: string): { statements: object[] } }).parse('declare class C {\n  a: number;\n}\n').statements;
		const written = String(engine.build.file(inFile({ ...declared, $trivia: { inner: [block(' first '), line] } })));
		expect(written.indexOf('first')).toBeLessThan(written.indexOf('// n'));
	});

	it.each([
		['line', line],
		['block', block(' b ')]
	])('refuses a %s comment on the pattern of a regex', async (_, comment) => {
		using engine = await engineIn('typescript', nodeStorage);
		const regex = { $path: 'literal.regex', pattern: { $path: 'literal.regex.pattern', $value: 'ab', $trivia: { trailing: [comment] } } };
		expect(() => engine.build.file(inFile({ $path: 'expression.assignment', left: 'x', right: regex }))).toThrow(/holds no comment of the kind/);
	});

	it('keeps an inner comment beside a leading one on the same statement', async () => {
		using engine = await engineIn('typescript', nodeStorage);
		expect(String(engine.build.file(inFile(returned({ leading: [block(' L ')], inner: [block(' I ')] }))))).toBe('/* L */ /* I */ return x;\n');
	});

	it('takes an inner comment for a body that holds a built statement, in an edit callback', async () => {
		using engine = await engineIn('typescript', nodeStorage);
		const built = engine.build.statement.return(returned());
		const holder = engine.build.declaration.function({ name: 'f', parameters: [], statements: [] });
		holder.$update((draft, build) => {
			statementsOf.typescript(draft).push((build as unknown as Builders['build']).declaration.function(functionWith([built], { inner: [block(' inside ')] })));
		});
		expect(String(holder)).toContain('function g(/* inside */) {');
	});

	it('spaces a plain comment built on its own that would read as a doc comment', async () => {
		using engine = await engineIn('typescript', nodeStorage);
		const comment = engine.build.comment.block(block('* @deprecated '));
		expect(String(comment)).toBe('/* * @deprecated */');
		expect(String(engine.build.file(inFile(returned({ leading: [comment] }))))).toBe('/* * @deprecated */ return x;\n');
	});
});
