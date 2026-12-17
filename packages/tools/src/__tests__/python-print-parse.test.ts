import { describe, expect, it } from 'vitest';
import { treeParser } from '../validate/common.ts';
import { namedSpans, ourLanguageOf } from './upstream-parse.ts';
import { upstreamLanguageOf } from '../validate/common.ts';

const PRINT_AS_A_NAME = ['print(a, b=c)\n', 'print(*f, **g,)\n', 'print(a, sep="")\n', 'print(**k)\n', 'print *a\n'];
const PRINT_AS_A_STATEMENT = ['print a\n', 'print a, b\n', 'print >> f, a\n', 'print >> f\n', 'print\n'];

describe('python reads print as a name or a statement wherever upstream does', () => {
	it.each([...PRINT_AS_A_NAME, ...PRINT_AS_A_STATEMENT])('reads %j as upstream does', async (text) => {
		using upstream = treeParser(await upstreamLanguageOf('python'));
		using ours = treeParser(await ourLanguageOf('python'));
		using theirs = upstream.parse(text);
		using mine = ours.parse(text);
		expect(mine.root.hasError).toBe(theirs.root.hasError);
		const spans = namedSpans(mine.root);
		expect([...namedSpans(theirs.root)].filter((span) => !spans.has(span))).toEqual([]);
	});
});
