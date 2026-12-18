import { describe, expect, it } from 'vitest';
import { treeParser } from '../validate/common.ts';
import { namedSpans, ourLanguageOf } from './upstream-parse.ts';
import { upstreamLanguageOf } from '../validate/common.ts';

const UPDATES_UNDER_A_UNARY = ['void a++;\n', 'delete a++;\n', '~a++;\n', '+a--;\n', '- -a++;\n'];

describe("typescript ranks a minted update expression by its owner's precedences", () => {
	it.each(UPDATES_UNDER_A_UNARY)('reads %j with the update inside the unary, as upstream does', async (text) => {
		using upstream = treeParser(await upstreamLanguageOf('typescript')).parse(text);
		using ours = treeParser(await ourLanguageOf('typescript')).parse(text);
		const theirs = namedSpans(upstream.root);
		const mine = namedSpans(ours.root);
		expect(ours.root.hasError).toBe(upstream.root.hasError);
		expect([...theirs].filter((span) => !mine.has(span))).toEqual([]);
	});
});
