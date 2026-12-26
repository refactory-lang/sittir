import { beforeAll, describe, expect, it } from 'vitest';
import { compileGrammar } from '../../compile.ts';
import { grammarPackage } from '../../../grammars.ts';
import { AssembledLeaf, storageNodeOf } from '../node-map.ts';
import { LAYOUT_KIND_BITS, leafEdgesOf } from '../layout-kinds.ts';
import type { NodeMap } from '../../types.ts';

let nodeMap: NodeMap;

const edgesOf = (kind: string) => {
	const leaf = storageNodeOf(nodeMap.nodes.get(kind));
	if (!(leaf instanceof AssembledLeaf)) throw new Error(`${kind} is no leaf`);
	return leafEdgesOf(leaf, nodeMap);
};

describe('the gaps a leaf takes at its edges', () => {
	beforeAll(async () => {
		nodeMap = (await compileGrammar({ package: grammarPackage('go') })).nodeMap;
	}, 120_000);

	it('leaves out a line break beside a leaf whose fixed text is one, as beside a pattern of them', () => {
		expect(edgesOf('line_break')).toEqual(edgesOf('source_file_text'));
		expect(edgesOf('line_break')!.trailing & LAYOUT_KIND_BITS['_newline']!).toBe(0);
		expect(edgesOf('line_break')!.trailing & LAYOUT_KIND_BITS['_space']!).not.toBe(0);
	});

	it('takes every gap beside a fixed text without whitespace', () => {
		expect(edgesOf('fallthrough_statement')).toBeUndefined();
	});

	it('takes every gap beside a text only a scanner gives', () => {
		expect(edgesOf('_newline')).toBeUndefined();
	});
});
