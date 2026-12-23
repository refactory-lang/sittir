import { describe, expect, it } from 'vitest';
import { errorNodesOf, treeParser, upstreamLanguageOf } from '../validate/common.ts';

const errorsOf = async (text: string): Promise<readonly (readonly [type: string, text: string])[]> => {
	using parser = treeParser(await upstreamLanguageOf('python'));
	using tree = parser.parse(text);
	return errorNodesOf(tree.root).map((node) => [node.type, node.text] as const);
};

describe('the nodes a parse reports an error at', () => {
	it('names none in a clean parse', async () => {
		expect(await errorsOf('x: A[int]\n')).toEqual([]);
	});

	it('names each error node, and not the nodes around it', async () => {
		expect(await errorsOf('x = )\ny = 1\n')).toEqual([['ERROR', ')']]);
	});

	it('names the node that holds a missing token the tree does not show', async () => {
		expect(await errorsOf('x: A[int][str]\n')).toEqual([['module', 'x: A[int][str]\n']]);
	});
});
