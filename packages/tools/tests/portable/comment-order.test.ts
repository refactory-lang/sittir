// Runs of line comments, put between the tokens of corpus sources, are written
// back by a portable read and build with the code around them unchanged, each
// in its place among the tokens: never later, alone on a line if it was alone,
// behind the same code if it was behind code, and earlier only within its own
// statement, since a comment above a statement still speaks of it and one on
// another statement's line does not. `KNOWN` lists the turns that still do not;
// it may only shrink. `SMTREE_COMMENT_VARIANTS` runs more of them than the list
// covers, and `SMTREE_COMMENT_REPORT` names the file they are written to. Each
// comment holds text that is wider in bytes than in characters, so an offset
// counted in one and used as the other moves a comment.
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

const WIDE = '中中中中中中中中';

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
	python: [1, 2, 25, 29, 31, 32, 35, 43, 46, 58, 60, 61, 67, 68, 69, 70, 74, 75, 76, 79, 90, 93, 103, 104, 109, 116, 125, 126, 127, 128, 136, 148, 157, 158, 161, 169, 172, 193, 194, 198, 200, 201, 203],
	rust: [1, 4, 5, 6, 8, 10, 11, 12, 13, 14, 15, 16, 20, 23, 24, 25, 26, 27, 30, 31, 37, 40, 43, 44, 45, 46, 47, 48, 51, 53, 54, 56, 58, 59, 60, 63, 65, 66, 68, 69, 80, 86, 87, 91, 100, 103, 104, 113, 118, 124, 130, 131, 137, 138, 139, 149, 151, 152, 153, 156, 157, 160, 162, 165, 166, 167],
	typescript: [0, 1, 3, 4, 12, 19, 20, 22, 24, 26, 28, 30, 31, 33, 36, 38, 39, 40, 43, 51, 52, 56, 58, 60, 63, 64, 65, 66, 67, 69, 70, 78, 79, 81, 89, 94, 99, 100, 103, 105, 108, 110, 113, 115, 116, 123, 124, 127, 128, 129, 131, 132, 133, 134, 135, 136, 138, 140, 143, 145, 146, 147, 149, 152, 155, 158, 162, 171, 174, 176, 178, 180, 182, 183, 186, 187, 188, 191, 192, 193],
	go: [1, 5, 7, 8, 14, 16, 17, 20, 21, 22, 27, 29, 30, 39, 41, 43, 47, 48, 50, 52, 53, 56, 57, 58, 59, 61, 62, 66, 67, 68, 69, 71, 73, 76, 78, 84, 86, 87, 89, 90, 91, 95, 99, 100, 107, 109, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 126, 127, 128, 129, 131, 132, 134, 135, 137, 138, 141, 146, 148, 154, 156, 157, 159, 160, 161],
	java: [4, 5, 7, 16, 18, 19, 20, 22, 23, 24, 25, 26, 28, 29, 30, 31, 33, 35, 37, 39, 41, 42, 43, 56, 61, 62, 65, 73, 82, 85, 88, 107, 116, 123, 124, 125, 127, 131, 136, 139, 140, 142, 143, 144, 154, 155, 156, 158, 161, 166, 167, 168, 169, 171, 173, 177, 178, 179, 187, 190, 197, 198, 201, 202],
	csharp: [1, 4, 12, 20, 22, 23, 25, 27, 30, 31, 33, 34, 37, 41, 50, 53, 56, 59, 61, 62, 63, 67, 68, 70, 78, 80, 102, 103, 105, 125, 137, 138, 141, 142, 143, 150, 152, 155, 156, 157, 158, 163]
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
		out += source.slice(from, gap.at) + gap.write(`${mark} zq${number}q ${WIDE}`);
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

const behindCode = (text: string, comment: string): boolean => {
	const at = text.indexOf(comment);
	return text.slice(text.lastIndexOf('\n', at) + 1, at).trim() !== '';
};

const faultOf = (grammar: Grammar, source: string, variant: string, gaps: readonly Gap[], written: string): string | undefined => {
	const mark = MARK[grammar];
	const found: { readonly number: number; readonly after: number }[] = [];
	let code = '';
	let from = 0;
	const stripped = characters(written);
	for (const match of stripped.matchAll(new RegExp(`${mark}zq(\\d+)q${WIDE}`, 'g'))) {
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
		const comment = `${mark} zq${number}q`;
		const behind = behindCode(variant, comment);
		if (behindCode(written, comment) !== behind) return `comment ${number} ${behind ? 'leaves the line of its code' : 'joins a line of code'}`;
		if (behind && after < before) return `comment ${number} is behind other code`;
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
			const fault = faultOf(grammar, source, variant, chosen, written);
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
