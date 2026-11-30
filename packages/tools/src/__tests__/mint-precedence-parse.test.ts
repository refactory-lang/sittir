import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { grammarPackageDir, sittirDirOf } from '@sittir/codegen/grammars';
import { languageAt, treeParser, upstreamWasmPath, type TSNode } from '../validate/common.ts';

const UPDATES_UNDER_A_UNARY = ['void a++;\n', 'delete a++;\n', '~a++;\n', '+a--;\n', '- -a++;\n'];

function namedSpans(root: TSNode): Set<string> {
	const spans = new Set<string>();
	const pending = [root];
	for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
		if (node.isNamed && !node.isError) spans.add(`${node.startIndex}-${node.endIndex}`);
		for (const child of node.children) if (child !== null) pending.push(child);
	}
	return spans;
}

describe("typescript ranks a minted update expression by its owner's precedences", () => {
	it.each(UPDATES_UNDER_A_UNARY)('reads %j with the update inside the unary, as upstream does', async (text) => {
		const wasm = upstreamWasmPath('typescript');
		if (wasm === undefined) throw new Error('no upstream parser for typescript');
		using upstream = treeParser(await languageAt(wasm)).parse(text);
		using ours = treeParser(await languageAt(join(sittirDirOf({ dir: grammarPackageDir('typescript') }), 'parser.wasm'))).parse(text);
		const theirs = namedSpans(upstream.root);
		const mine = namedSpans(ours.root);
		expect(ours.root.hasError).toBe(upstream.root.hasError);
		expect([...theirs].filter((span) => !mine.has(span))).toEqual([]);
	});
});
