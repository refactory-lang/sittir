// Runs of line comments, put between the tokens of corpus sources, are written
// back by a portable read and build with the code around them unchanged, each
// in its place among the tokens: never later, and earlier only within its own
// statement, since a comment above a statement still speaks of it and one on
// another statement's line does not. `KNOWN` lists the turns that still do not;
// it may only shrink. `SMTREE_COMMENT_VARIANTS` runs more of them than the list
// covers, and `SMTREE_COMMENT_REPORT` names the file they are written to.
import { writeFileSync } from 'node:fs';
import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { loadCorpusEntries } from '@semmetree/codegen/corpus';
import { languageByName } from '../../src/languages.ts';

interface Parsed {
	readonly $type: number;
	readonly $errors: readonly unknown[];
	readonly $query?: () => { readonly $descendants: Iterable<{ readonly $type: number }> };
}

interface Engine extends Disposable {
	readonly kinds: Readonly<Record<string, number>>;
	readonly build: { file(structure: unknown): unknown };
	parse(source: string): unknown;
	render(node: unknown): { toString(): string };
}

const MARK = { python: '#', rust: '//', typescript: '//', go: '//', java: '//', csharp: '//' } as const;
type Grammar = keyof typeof MARK;

const OWN: Partial<Record<Grammar, readonly string[]>> = {
	python: ['def f():\n    pass\n    pass\n    missing()\n', 'def f():\n    break\n    continue\n    missing()\n', 'if x:\n    pass\nelse:\n    g(a, b)\n'],
	typescript: ['function f() {\n    break;\n    continue;\n    missing();\n}\n', 'function f() {\n    ;\n    ;\n    missing();\n}\n'],
	rust: ['fn f() {\n    loop {\n        break;\n        continue;\n        missing();\n    }\n}\n'],
	go: ['package p\n\nfunc f() {\n\tbreak\n\tcontinue\n\tmissing()\n}\n'],
	java: ['class C {\n    void f() {\n        break;\n        continue;\n        missing();\n    }\n}\n'],
	csharp: ['class C {\n    void F() {\n        break;\n        continue;\n        missing();\n    }\n}\n']
};

const REFUSALS = /holds? no comments?\b|takes no \$trivia|can't be written here|is not empty/;
const LISTED = 150;
const VARIANTS = Number(process.env.SMTREE_COMMENT_VARIANTS ?? LISTED);
const REPORT = process.env.SMTREE_COMMENT_REPORT;

const KNOWN: Record<Grammar, readonly number[]> = {
	python: [1, 2, 43, 46, 60, 68, 76, 90, 125, 126, 136, 169, 172, 200],
	rust: [4, 11, 16, 26, 37, 40, 60, 113, 137, 138, 149, 157, 160, 166],
	typescript: [1, 3, 24, 30, 36, 43, 64, 94, 103, 115, 131, 133, 136, 143, 145, 146, 155, 176, 182, 188],
	go: [47, 52, 100, 122],
	java: [37, 173],
	csharp: [1, 20, 103, 141, 158]
};

const seeded = (seed: number): (() => number) => {
	let state = seed;
	return () => {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return state / 0x100000000;
	};
};

interface Gap {
	readonly at: number;
	readonly write: (comment: string) => string;
}

const gapsOf = (source: string, mark: string): readonly Gap[] => {
	const gaps: Gap[] = [];
	let start = 0;
	for (const line of source.replace(/\n$/, '').split('\n')) {
		const indent = /^[ \t]*/.exec(line)![0];
		if (line.trim() !== '') gaps.push({ at: start, write: (comment) => `${indent}${comment}\n` });
		for (const opening of line.matchAll(/[([{,](?=\s*\S)/g)) gaps.push({ at: start + opening.index + 1, write: (comment) => ` ${comment}\n${indent}    ` });
		if (line.trim() !== '' && !line.includes(mark)) gaps.push({ at: start + line.length, write: (comment) => ` ${comment}` });
		start += line.length + 1;
	}
	return gaps;
};

const withComments = (source: string, gaps: readonly Gap[], mark: string): string => {
	let out = '';
	let from = 0;
	for (const [number, gap] of gaps.entries()) {
		out += source.slice(from, gap.at) + gap.write(`${mark} zq${number}q`);
		from = gap.at;
	}
	return out + source.slice(from);
};

const characters = (text: string): string => text.replace(/[\s,;]/g, '');

const BOUNDARIES: Record<Grammar, { readonly marks: RegExp; readonly lines: boolean }> = {
	python: { marks: /(?!)/, lines: true },
	rust: { marks: /[;{}]/, lines: false },
	typescript: { marks: /[;{}]/, lines: true },
	go: { marks: /[;{}]/, lines: true },
	java: { marks: /[;{}]/, lines: false },
	csharp: { marks: /[;{}]/, lines: false }
};

const leavesStatement = (grammar: Grammar, passed: string): boolean => {
	const { marks, lines } = BOUNDARIES[grammar];
	if (marks.test(passed)) return true;
	if (!lines) return false;
	let depth = 0;
	for (const character of passed) {
		if (character === '(' || character === '[' || (grammar === 'python' && character === '{')) depth++;
		else if (character === ')' || character === ']' || (grammar === 'python' && character === '}')) depth--;
		else if (character === '\n' && depth === 0) return true;
	}
	return false;
};

const faultOf = (grammar: Grammar, source: string, gaps: readonly Gap[], written: string): string | undefined => {
	const mark = MARK[grammar];
	const found: { readonly number: number; readonly after: number }[] = [];
	let code = '';
	let from = 0;
	const stripped = characters(written);
	for (const match of stripped.matchAll(new RegExp(`${mark}zq(\\d+)q`, 'g'))) {
		code += stripped.slice(from, match.index);
		found.push({ number: Number(match[1]), after: code.length });
		from = match.index + match[0].length;
	}
	code += stripped.slice(from);
	if (code !== characters(source)) return 'the code changed';
	const numbers = found.map(({ number }) => number);
	if (gaps.some((_, number) => !numbers.includes(number))) return 'a comment is lost';
	if (numbers.length !== gaps.length) return 'a comment is written twice';
	if (numbers.some((number, at) => number !== at)) return 'the comments are in another order';
	const indexes = [...source.matchAll(/[^\s,;]/g)].map((match) => match.index);
	for (const { number, after } of found) {
		const gap = gaps[number]!;
		const before = characters(source.slice(0, gap.at)).length;
		if (after > before && /[^)\]}]/.test(code.slice(before, after))) return `comment ${number} is later than in the source`;
		if (after < before && leavesStatement(grammar, source.slice(indexes[after]!, gap.at))) return `comment ${number} is before its statement`;
	}
	return undefined;
};

describe.each(['arena', 'object'] as const)('comments in a row keep their place among the tokens through a portable read and build, in %s storage', (nodeStorage) => {
	const report: unknown[] = [];
	const engines: Engine[] = [];
	afterAll(() => {
		engines.forEach((engine) => engine[Symbol.dispose]());
		if (REPORT !== undefined) writeFileSync(`${REPORT}.${nodeStorage}.json`, JSON.stringify(report, null, 1));
	});

	it.each(Object.keys(MARK) as Grammar[])('%s', async (grammar) => {
		const language = await languageByName(grammar);
		const strict = (await createEngine(language, { api: 'strict' })) as unknown as Engine;
		const portable = (await createEngine(language, { api: 'portable' as 'strict', nodeStorage })) as unknown as Engine;
		engines.push(strict, portable);
		const names = new Map(Object.entries(strict.kinds).map(([name, id]) => [id, name]));
		const shape = (text: string): string | undefined => {
			const root = strict.parse(text) as Parsed;
			if (root.$errors.length > 0 || typeof root.$query !== 'function') return undefined;
			return [...root.$query().$descendants].flatMap((node) => (/comment/i.test(names.get(node.$type)!) ? [] : [node.$type])).join();
		};
		const rebuilt = (text: string): string => String(portable.render(portable.build.file(portable.parse(text))));

		const sources = [...(OWN[grammar] ?? []), ...loadCorpusEntries(grammar).map((entry) => entry.source)];
		const plains = new Map<number, string | null>();
		const plainOf = (index: number): string | null => {
			let plain = plains.get(index);
			if (plain !== undefined) return plain;
			const source = sources[index]!;
			plain = shape(source) ?? null;
			try {
				if (plain !== null && characters(rebuilt(source)) !== characters(source)) plain = null;
			} catch {
				plain = null;
			}
			plains.set(index, plain);
			return plain;
		};

		const wrong = new Map<number, unknown>();
		let checked = 0;
		let refused = 0;
		for (let turn = 0; checked + refused < VARIANTS && turn < VARIANTS * 12; turn++) {
			const index = turn % sources.length;
			const source = sources[index]!;
			const plain = plainOf(index);
			const gaps = gapsOf(source, MARK[grammar]);
			if (plain === null || gaps.length < 2) continue;
			const random = seeded(0x5eed + turn);
			random();
			const count = 2 + Math.floor(random() * 2);
			const first = Math.floor(random() * Math.max(1, gaps.length - count + 1));
			const chosen = gaps.slice(first, first + count);
			const variant = withComments(source, chosen, MARK[grammar]);
			if (shape(variant) !== plain) continue;
			const fail = (found: { readonly written?: string; readonly refusal?: string; readonly fault?: string }): void => {
				wrong.set(turn, { variant, ...found });
				report.push({ grammar, turn, variant, ...found });
			};
			let written: string;
			try {
				written = rebuilt(variant);
			} catch (error) {
				const message = (error as Error).message.split('\n')[0]!;
				if (REFUSALS.test(message)) refused++;
				else fail({ refusal: message });
				continue;
			}
			checked++;
			const fault = faultOf(grammar, source, chosen, written);
			if (fault !== undefined) fail({ written, fault: fault.replace(/\d+ /, '') });
		}
		if (REPORT !== undefined) process.stdout.write(`${grammar} ${nodeStorage}: ${[...plains.values()].filter((plain) => plain !== null).length} sources, ${checked} written, ${refused} refused, ${wrong.size} wrong\n`);
		expect(checked).toBeGreaterThan(VARIANTS / 2);
		if (VARIANTS !== LISTED) return;
		const known = new Set(KNOWN[grammar]);
		expect([...wrong].filter(([turn]) => !known.has(turn))).toEqual([]);
		expect(KNOWN[grammar].filter((turn) => !wrong.has(turn)), 'a turn that lost its fault leaves the list').toEqual([]);
	}, Math.max(150_000, VARIANTS * 400));
});
