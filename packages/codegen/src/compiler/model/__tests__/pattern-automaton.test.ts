import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allGrammars, grammarPackage, sittirDirOf } from '../../../grammars.ts';
import { compileGrammar } from '../../compile.ts';
import { loadGeneratedIdTables } from '../../generated-metadata.ts';
import { anchoredLeafRegex, literalPrefixOf } from '../leaf-pattern.ts';
import { backtracksExponentially } from '../pattern-ambiguity.ts';
import { acceptsSomeEndingWith, acceptsSomeStartingWith, admitsInside, armsThrough, breaksStandAlone, carriageReturnsOf, dfaAccepts, endsWithLineBreak, includesNonEmpty, leadingChars, lineBreaksOf, opensLineEnd, patternDfa, patternsMeet, requiresNonSpace, shortestEndings, uniqueShortestAccepted } from '../pattern-automaton.ts';
import { CharSet, shortestAccepted, type PatternDfa } from '@sittir/model/pattern-automaton';
import { lineTerminated, lineTerminatedKinds, triviaKinds } from '../trivia.ts';
import { storageNodeOf } from '../node-map.ts';

type NodeMap = Awaited<ReturnType<typeof compileGrammar>>['nodeMap'];

const nodeMaps = new Map<string, Promise<NodeMap>>();

function nodeMapOf(grammar: string): Promise<NodeMap> {
	let pending = nodeMaps.get(grammar);
	if (pending === undefined) {
		pending = loadGeneratedIdTables(grammar).then(
			async (generatedIdTables) => (await compileGrammar({ package: grammarPackage(grammar), generatedIdTables })).nodeMap
		);
		nodeMaps.set(grammar, pending);
	}
	return pending;
}

function patternsIn(root: unknown, found: Set<string>): void {
	const seen = new Set<object>();
	const visit = (rule: unknown): void => {
		if (rule === null || typeof rule !== 'object' || seen.has(rule)) return;
		seen.add(rule);
		const node = rule as Record<string, unknown>;
		if (node.type === 'PATTERN' && typeof node.value === 'string') found.add(node.value);
		for (const value of Object.values(node)) (Array.isArray(value) ? value : [value]).forEach(visit);
	};
	visit(root);
}

async function grammarPatterns(grammar: string): Promise<Set<string>> {
	const found = new Set<string>();
	patternsIn(JSON.parse(readFileSync(join(sittirDirOf(grammarPackage(grammar)), 'src', 'grammar.json'), 'utf8')).rules, found);
	const nodeMap = await nodeMapOf(grammar);
	for (const node of nodeMap.nodes.values()) patternsIn(nodeMap.normalizedRules[storageNodeOf(node).kind], found);
	return found;
}

function sampler(seed: number): (n: number) => number {
	let state = seed;
	return (n) => {
		state = (state * 1103515245 + 12345) % 2147483648;
		return state % n;
	};
}

function acceptedWalks(dfa: PatternDfa, pick: (n: number) => number, count: number): string[] {
	const walks: string[] = [];
	for (let i = 0; i < count; i++) {
		let at = 0;
		let text = '';
		for (let step = 0; step < 12 && !(dfa.states[at]!.accepting && pick(3) === 0); step++) {
			const edges = dfa.states[at]!.edges;
			if (edges.length === 0) break;
			const edge = edges[pick(edges.length)]!;
			const [lo, hi] = edge.set.ranges[pick(edge.set.ranges.length)]!;
			const cp = lo + pick(Math.min(hi - lo + 1, 200));
			text += String.fromCodePoint(cp >= 0xd800 && cp <= 0xdfff ? 0x41 : cp);
			at = edge.to;
		}
		if (dfa.states[at]!.accepting) walks.push(text);
	}
	return walks;
}

describe('pattern automaton', () => {
	for (const grammar of allGrammars()) {
		it(`${grammar}: every grammar and node-map pattern has a DFA that agrees with the JavaScript engine`, async () => {
			const pick = sampler(7);
			for (const pattern of await grammarPatterns(grammar)) {
				const dfa = patternDfa(pattern);
				expect(dfa, pattern).toBeDefined();
				const engine = anchoredLeafRegex('probe', pattern) ?? /^$/u;
				const alphabet = [...new Set([...pattern, 'a', '0', '1', ' ', '\n', '"', '\\', '_', 'x', '.', 'é'])];
				const samples = new Set(['', 'a', '0', 'abc', '123', ' ', '\n', 'a\nb', ...acceptedWalks(dfa!, pick, 100)]);
				for (let i = 0; i < 200; i++) {
					samples.add(Array.from({ length: pick(7) }, () => alphabet[pick(alphabet.length)]).join(''));
				}
				for (const text of samples) expect(dfaAccepts(dfa!, text), `${pattern} on ${JSON.stringify(text)}`).toBe(engine.test(text));
			}
		}, 120_000);
	}

	const SEPARATORS = CharSet.chars('\u2028\u2029');
	const every = lineBreaksOf(['\n', '\r\n', '\r'], SEPARATORS);
	const kept = lineBreaksOf(['\n', '\r\n'], SEPARATORS);

	it('opens a line end for a run that absorbs the rest of a line and ends at every arm', () => {
		expect(opensLineEnd('.*', kept)).toBe(true);
		expect(opensLineEnd('[^\\r\\n\\u2028\\u2029]*', every)).toBe(true);
		expect(opensLineEnd('#!(?<content>.*)', kept)).toBe(true);
		expect(opensLineEnd('.*\\n?', kept)).toBe(true);
		expect(opensLineEnd(';[^\\n\\r ]*(?: [^\\n\\r ]*)*', kept)).toBe(true);
		expect(opensLineEnd('[^"\\\\\\r\\n]+', kept)).toBe(false);
		expect(opensLineEnd('a.*b', kept)).toBe(false);
		expect(opensLineEnd('[\\s\\S]*', kept)).toBe(false);
		expect(opensLineEnd('[^]*', kept)).toBe(false);
		expect(dfaAccepts(patternDfa('[^]')!, '\n')).toBe(true);
		expect(dfaAccepts(patternDfa('a[]')!, 'a]')).toBe(false);
	});

	it('reads the rest of a line as every character a render can write on it', () => {
		const ascii = lineBreaksOf(['\n', '\r\n'], CharSet.chars('\v\f'));
		expect(opensLineEnd('[^\\s]+', ascii)).toBe(false);
		expect(opensLineEnd('[^\\n\\r\\v\\f]*', ascii)).toBe(true);
		expect(opensLineEnd('[^\\n\\r\\t]*', ascii)).toBe(false);
	});

	it("passes an arm through a run whose characters take it, as tree-sitter's dot takes a carriage return", () => {
		expect(armsThrough(patternDfa('.*')!, every)).toEqual(['\r']);
		expect(armsThrough(patternDfa('#!(?<content>.*)')!, every)).toEqual(['\r']);
		expect(armsThrough(patternDfa('.*\\n?')!, every)).toEqual(['\r']);
		expect(armsThrough(patternDfa('[^\\r\\n\\u2028\\u2029]*')!, every)).toEqual([]);
		expect(armsThrough(patternDfa('[\\s\\S]*')!, every)).toEqual(['\n', '\r\n', '\r']);
		expect(opensLineEnd('.*', every)).toBe(false);
	});

	it("reads a pattern's digit, space and word classes as tree-sitter lexes them", () => {
		expect(dfaAccepts(patternDfa('\\s')!, '\u00a0')).toBe(false);
		expect(dfaAccepts(patternDfa('[^\\s]')!, '\u00a0')).toBe(true);
		expect(dfaAccepts(patternDfa('\\w')!, 'é')).toBe(false);
		expect(dfaAccepts(patternDfa('[\\s\\S]')!, '\u{1F600}')).toBe(true);
	});

	it('refuses syntax outside the tree-sitter dialect', () => {
		expect(patternDfa('a(?=b)')).toBeUndefined();
		expect(patternDfa('(a)\\1')).toBeUndefined();
		expect(opensLineEnd('\\bword', kept)).toBeUndefined();
	});

	it('marks the kinds whose token absorbs the rest of the line, and no string fragment', async () => {
		const expected: Record<string, { trivia: string[]; other: string[] }> = {
			rust: {
				trivia: ['line_comment'],
				other: ['doc_comment', 'line_comment_doc_inner', 'line_comment_doc_outer', 'line_comment_extra_slashes', 'line_comment_regular']
			},
			typescript: { trivia: ['comment_line', 'html_comment'], other: ['hash_bang_line'] },
			python: { trivia: ['comment'], other: [] },
			regex: { trivia: [], other: [] },
			scm: { trivia: ['comment'], other: [] }
		};
		for (const [grammar, { trivia, other }] of Object.entries(expected)) {
			const nodeMap = await nodeMapOf(grammar);
			const terminated = [...nodeMap.nodes.keys()].filter((kind) => lineTerminated(nodeMap, kind) === true).sort();
			const triviaSet = triviaKinds(nodeMap);
			expect(terminated.filter((kind) => triviaSet.has(kind)), grammar).toEqual(trivia);
			expect(terminated.filter((kind) => !triviaSet.has(kind)), grammar).toEqual(other);
		}
	}, 120_000);

	it('flags only the outermost kind of each line-ending chain, trivia or not', async () => {
		const expected: Record<string, string[]> = {
			rust: ['line_comment'],
			typescript: ['comment_line', 'hash_bang_line', 'html_comment'],
			python: ['comment'],
			regex: [],
			scm: ['comment']
		};
		for (const [grammar, kinds] of Object.entries(expected)) {
			expect([...lineTerminatedKinds(await nodeMapOf(grammar))].sort(), grammar).toEqual(kinds);
		}
	}, 120_000);
});

describe('endsWithLineBreak and requiresNonSpace', () => {
	const dfa = (pattern: string) => patternDfa(pattern)!;

	it('finds a pattern whose every text ends at a line break', () => {
		const breaks = CharSet.chars('\r\n');
		expect(endsWithLineBreak(dfa('\\\\(?:\\r)?\\n'), breaks)).toBe(true);
		expect(endsWithLineBreak(dfa('#.*'), breaks)).toBe(false);
		expect(endsWithLineBreak(dfa('\\n'), breaks)).toBe(true);
		expect(endsWithLineBreak(dfa('a\\nb'), breaks)).toBe(false);
		expect(endsWithLineBreak(dfa('(?:x\\n)+'), breaks)).toBe(true);
		expect(endsWithLineBreak(dfa('(?:x\\n)+x?'), breaks)).toBe(false);
		expect(endsWithLineBreak(dfa('[\\r?][\\n\\u2028\\u2029]'), breaks)).toBe(false);
	});

	it("tells a pattern that needs a character outside the grammar's whitespace from one that can be all whitespace", () => {
		const whitespace = CharSet.chars(' \t\r\n');
		expect(requiresNonSpace(dfa('\\\\(?:\\r)?\\n'), whitespace)).toBe(true);
		expect(requiresNonSpace(dfa('\\n'), whitespace)).toBe(false);
		expect(requiresNonSpace(dfa('[ \\t]*'), whitespace)).toBe(false);
		expect(requiresNonSpace(dfa('\\u00a0'), whitespace)).toBe(true);
		expect(requiresNonSpace(dfa('\\u00a0'), whitespace.union(CharSet.chars('\u00a0')))).toBe(false);
	});
});

describe('breaksStandAlone', () => {
	const standAlone = (pattern: string): boolean => breaksStandAlone(patternDfa(pattern)!, CharSet.chars('\r\n'));

	it('is true when each text is line breaks or holds none, and some text is line breaks', () => {
		expect(['\\n+', '(?:\\n+)|;|\\0', '\\r?\\n', '[^x]'].map(standAlone)).toEqual([true, true, true, true]);
	});

	it('is false when a text holds a line break beside another character, or no text holds one', () => {
		expect(['[^x]+', '\\\\\\r?\\n', '\\n*;', ';', '.*\\n?'].map(standAlone)).toEqual([false, false, false, false, false]);
	});
});

describe('carriageReturnsOf', () => {
	const returnsOf = (pattern: string) => carriageReturnsOf(patternDfa(pattern)!);

	it('is swallowed where a text that could end takes it and takes no line feed', () => {
		for (const pattern of ['//[^\\n]*', '#.*', '[^"\\\\\\n]+']) expect(returnsOf(pattern), pattern).toEqual({ swallowed: true, held: false });
	});

	it('is held where the text takes a line feed there too', () => {
		expect(returnsOf('\\\\[^xu]')).toEqual({ swallowed: false, held: true });
		expect(returnsOf('\\S([^/\\n]|\\/[^*]|\\\\\\r?\\n)*')).toEqual({ swallowed: true, held: true });
	});

	it('is neither where a text never stops between the two, or a text that could not end takes it', () => {
		for (const pattern of ['[^"\\\\]+', '//[^\\r\\n]*', '\\\\\\r?\\n', '\\\\.']) expect(returnsOf(pattern), pattern).toEqual({ swallowed: false, held: false });
	});
});

describe('admitsInside', () => {
	const dfa = (pattern: string): PatternDfa => patternDfa(pattern)!;
	it('is true when some accepted text holds the literal with more text after it', () => {
		expect(admitsInside(dfa('[^]*'), '*/')).toBe(true);
		expect(admitsInside(dfa('[\\s\\S]*'), '"#')).toBe(true);
		expect(admitsInside(dfa('a[b]*c'), 'bb')).toBe(true);
	});
	it('is false when no accepted text can hold it', () => {
		expect(admitsInside(dfa('[^"\\\\]+'), '"')).toBe(false);
		expect(admitsInside(dfa('[^`\\\\$]+'), '${')).toBe(false);
		expect(admitsInside(dfa('a[b]*c'), 'cb')).toBe(false);
	});
	it('does not count the literal as the end of the text', () => {
		expect(admitsInside(dfa('.*\\n?'), '\n')).toBe(false);
		expect(admitsInside(dfa('ab'), 'b')).toBe(false);
		expect(admitsInside(dfa('abc'), 'b')).toBe(true);
	});
});

describe('leadingChars and shortestAccepted', () => {
	const dfa = (pattern: string) => patternDfa(pattern)!;

	it('reads the characters a pattern can start with, not the ones it only contains', () => {
		const lead = (pattern: string) => [...'"\'`\\a#*rbcx'].filter((char) => leadingChars(dfa(pattern)).has(char.codePointAt(0)!)).join('');
		expect(lead('\\\\*["\'`]+')).toBe('"\'`\\');
		expect(lead('"#*')).toBe('"');
		expect(lead('[bc]?r#*"')).toBe('rbc');
		expect(lead('x[\\s\\S]*')).toBe('x');
	});

	it('finds the shortest text a pattern accepts', () => {
		expect(shortestAccepted(dfa('[a-zA-Z]*["\'`]+'))).toBe('"');
		expect(shortestAccepted(dfa('[bc]?r#*"'))).toBe('r"');
		expect(shortestAccepted(dfa('"#*'))).toBe('"');
		expect(shortestAccepted(dfa('[^]*'))).toBe('');
	});
});

describe('patternsMeet', () => {
	const dfa = (pattern: string) => patternDfa(pattern)!;

	it('holds when some text is accepted by both', () => {
		expect(patternsMeet(dfa("[^'\\\\]"), dfa('a|b|f|n|r|t|v'))).toBe(true);
		expect(patternsMeet(dfa('ab+'), dfa('a*b'))).toBe(true);
	});

	it('holds when both accept the empty text', () => {
		expect(patternsMeet(dfa('a*'), dfa('b*'))).toBe(true);
	});

	it('does not hold when no text is accepted by both', () => {
		expect(patternsMeet(dfa('[0-7]{3}'), dfa('[0-9a-f]{2}'))).toBe(false);
		expect(patternsMeet(dfa('a+'), dfa('b*'))).toBe(false);
	});
});

describe('includesNonEmpty', () => {
	const dfa = (pattern: string) => patternDfa(pattern)!;

	it('holds when every non-empty text the inner pattern accepts, the outer one accepts', () => {
		expect(includesNonEmpty(dfa('(?:\\\\[\\s\\S])*'), dfa('[\\s\\S]+'))).toBe(true);
		expect(includesNonEmpty(dfa('ab|ac'), dfa('a[bc]'))).toBe(true);
		expect(includesNonEmpty(dfa('a*'), dfa('a+'))).toBe(true);
	});

	it('fails on a text the outer pattern refuses, however far in it is', () => {
		expect(includesNonEmpty(dfa('(?:\\\\[\\s\\S])*'), dfa('\\\\[nt]'))).toBe(false);
		expect(includesNonEmpty(dfa('a[bc]'), dfa('ab'))).toBe(false);
		expect(includesNonEmpty(dfa('ab*c'), dfa('ab{0,3}c'))).toBe(false);
	});
});

describe('acceptsSomeStartingWith and acceptsSomeEndingWith', () => {
	const dfa = (pattern: string) => patternDfa(pattern)!;

	it('finds an accepted text that begins or ends with the given text', () => {
		expect(acceptsSomeStartingWith(dfa('[0-9a-f]+'), 'f')).toBe(true);
		expect(acceptsSomeStartingWith(dfa('[0-9a-f]+'), '0x')).toBe(false);
		expect(acceptsSomeEndingWith(dfa('[0-9a-f]+'), 'f')).toBe(true);
		expect(acceptsSomeEndingWith(dfa('(?:[0-9]+_?)+'), 'L')).toBe(false);
	});

	it('counts the text itself as an accepted text that begins and ends with it', () => {
		expect(acceptsSomeStartingWith(dfa('ab'), 'ab')).toBe(true);
		expect(acceptsSomeEndingWith(dfa('ab'), 'ab')).toBe(true);
		expect(acceptsSomeStartingWith(dfa('ab'), 'abc')).toBe(false);
	});

	it('finds the text anywhere a run of the pattern can stop', () => {
		expect(acceptsSomeEndingWith(dfa('a(?:b|cL)'), 'L')).toBe(true);
		expect(acceptsSomeEndingWith(dfa('a(?:b|cL)c'), 'L')).toBe(false);
	});
});

describe('shortestEndings', () => {
	const endings = (pattern: string) => [...shortestEndings(patternDfa(pattern)!)].sort();

	it('gives, for each character a text can end in, the shortest text that does', () => {
		expect(endings('0|[1-9][0-9]*')).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']);
		expect(endings('[1-9][0-9_]*')).toEqual(['1', '10', '1_', '2', '3', '4', '5', '6', '7', '8', '9']);
		expect(endings('0[xX][ab]+n?')).toEqual(['0xa', '0xan', '0xb']);
	});

	it('gives nothing for a pattern no printable text matches', () => {
		expect(endings('\n')).toEqual([]);
	});
});

describe('uniqueShortestAccepted', () => {
	const dfa = (pattern: string): PatternDfa => patternDfa(pattern)!;

	it('reads the shortest text a pattern admits when exactly one string has that length', () => {
		expect(uniqueShortestAccepted(dfa('\\n+'))).toBe('\n');
		expect(uniqueShortestAccepted(dfa('\\r?\\n'))).toBe('\n');
		expect(uniqueShortestAccepted(dfa('a*b+c?d'))).toBe('bd');
		expect(uniqueShortestAccepted(dfa('(ab)+'))).toBe('ab');
		expect(uniqueShortestAccepted(dfa('ab|abc'))).toBe('ab');
	});

	it('reads nothing when two strings share the shortest length', () => {
		for (const pattern of ['[\\r\\n]+', 'a|b', '\\s+', '.']) expect(uniqueShortestAccepted(dfa(pattern)), pattern).toBeUndefined();
	});
});

describe('an end anchor inside a pattern', () => {
	const pattern = '^///([^/]|$)';

	it('leaves the literal text before it readable', () => {
		expect(literalPrefixOf(pattern)).toBe('///');
	});

	it('is still a pattern no automaton is built for, and no backtracking answer is given for', () => {
		expect(patternDfa(pattern)).toBeUndefined();
		expect(backtracksExponentially('(a|$)b')).toBeUndefined();
	});
});
