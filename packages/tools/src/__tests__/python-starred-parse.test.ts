import { describe, expect, it } from 'vitest';
import { treeParser, type TSNode } from '../validate/common.ts';
import { ourLanguageOf } from './upstream-parse.ts';
import { upstreamLanguageOf } from '../validate/common.ts';

const STARRED_RIGHT_HAND_SIDES = ['x = *a, *b\n', 'x = *a, b\n', 'x = b, *a\n', 'x = y = *a, *b\n'];

function kindsSpanning(root: TSNode, start: number, end: number): string[] {
	const kinds: string[] = [];
	const pending = [root];
	for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
		if (node.isNamed && node.startIndex === start && node.endIndex === end) kinds.push(node.type);
		for (const child of node.children) if (child !== null) pending.push(child);
	}
	return kinds;
}

describe('python reads a starred right-hand side as an expression list, as upstream does', () => {
	it.each(STARRED_RIGHT_HAND_SIDES)('reads the right-hand side of %j as an expression list', async (text) => {
		using upstream = treeParser(await upstreamLanguageOf('python'));
		using ours = treeParser(await ourLanguageOf('python'));
		using theirs = upstream.parse(text);
		using mine = ours.parse(text);
		const [start, end] = [text.lastIndexOf('= ') + 2, text.length - 1];
		expect(kindsSpanning(theirs.root, start, end)).toEqual(['expression_list']);
		expect(mine.root.hasError).toBe(false);
		expect(kindsSpanning(mine.root, start, end)).toEqual(['expression_list']);
	});
});
