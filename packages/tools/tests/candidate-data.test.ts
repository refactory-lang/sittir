import { afterAll, describe, expect, it } from 'vitest';
import { sharedEngine } from '@semmetree/common/testing';
import { createEngine } from '@semmetree/common';
import { sidesOf, treeOf } from '@semmetree/common/utils';
import type { AnyUntypedNode, NodeTrivia } from '@semmetree/types';
import python from '../../python/src/index.ts';
import { loadNativeEngine, loadSlotAccessorOf, materializeDetached, tableSides, disposeNativeEngines } from '../src/validate/common.ts';
import { candidateData } from '../src/validate/read-render-parse.ts';

afterAll(disposeNativeEngines);

const py = await sharedEngine(() => createEngine(python, { nodeStorage: 'object' }));
const native = await loadNativeEngine('python');
const accessorOf = await loadSlotAccessorOf('python');
const render = (node: AnyUntypedNode): string => native.render(node).toString();
const triviaOf = (node: object): NodeTrivia | undefined => (node as { readonly $_layout?: { readonly trivia?: NodeTrivia } }).$_layout?.trivia;

/** The block of the first `case` clause in `source`, detached and carrying its table sides as a lane's copy does. */
function caseBlock(source: string): AnyUntypedNode {
	const root = py.parse(source);
	const clause = root.$query().$descendants.ofType(py.kinds.CaseClause).at(0);
	if (clause === undefined || !py.is.caseClause(clause)) throw new Error('expected a case clause');
	const block = clause.$query().$descendants.ofType(py.kinds.Block).at(0);
	if (block === undefined) throw new Error('expected a block');
	const tree = treeOf(block);
	if (tree === undefined) throw new Error('expected a parsed block');
	const data = materializeDetached(block, accessorOf) as AnyUntypedNode & { $_layout?: object };
	return { ...data, $_layout: { ...data.$_layout, trivia: tableSides(block, accessorOf, (read) => read) } } as AnyUntypedNode;
}

describe('a candidate rendered alone is its own span', () => {
	it("leaves out the leading side the table gives a case body, which lies before the body's span", () => {
		const data = caseBlock('match x:\n    case C():\n        # no args\n        foo1()\n');
		expect(render(data)).toContain('# no args');
		expect(render(candidateData(data, triviaOf))).not.toContain('# no args');
	});

	it('of a parsed record view is the node without its outer sides, and leaves the tree and the view as they were', async () => {
		using arena = await createEngine(python, { nodeStorage: 'arena' });
		const source = 'x = 1\n# lead\nfoo()\n';
		const root = arena.parse(source);
		const held = [...root.$query().$descendants].find((node) => typeof node !== 'number' && sidesOf(node)?.leading !== undefined);
		if (held === undefined) throw new Error('expected a node holding the comment');
		const candidate = candidateData(held as unknown as AnyUntypedNode, sidesOf);
		expect(arena.render(candidate as never).toString()).toBe('foo()');
		expect(arena.render(held).toString()).toBe('# lead\nfoo()');
		expect(arena.render(root).toString()).toBe(source);
	});

	it('of a built record is the node without the outer sides a write gave it, which the node keeps', async () => {
		using arena = await createEngine(python, { nodeStorage: 'arena' });
		const b = arena.build;
		const statement = b.expressionStatement(b.call({ callee: b.identifier('foo'), arguments: b.argumentList() }));
		statement.$update((draft) => {
			draft.$trivia.leading = [b.comment(' lead')];
		});
		const candidate = candidateData(statement as unknown as AnyUntypedNode, sidesOf);
		expect(arena.render(candidate as never).toString()).toBe('foo()');
		expect(arena.render(statement).toString()).toBe('# lead\nfoo()');
	});
});
