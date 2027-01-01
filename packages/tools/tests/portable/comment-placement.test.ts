import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
