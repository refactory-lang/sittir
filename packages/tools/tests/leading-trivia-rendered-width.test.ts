import { afterAll, describe, expect, it } from 'vitest';
import { sharedEngine } from '@semmetree/common/testing';
import { createEngine } from '@semmetree/common';
import { sidesOf } from '@semmetree/common/utils';
import type { AnyUntypedNode } from '@semmetree/types';
import python from '../../python/src/index.ts';
import typescript from '../../typescript/src/index.ts';
import { fixtureReplayOf, loadNativeEngine, loadSlotAccessorOf, materializeDetached, disposeNativeEngines } from '../src/validate/common.ts';
import { leadingTriviaRenderedWidth } from '../src/validate/read-render-parse.ts';

afterAll(disposeNativeEngines);

/**
 * The width the read-render-parse lookup skips is the leading trivia the
 * render printed. A type argument is an alias envelope around its content, and
 * both name one parser node: the line gap before it is the envelope's, which a
 * root render leaves out, so the width is the owned comment and nothing else.
 */
const ts = await sharedEngine(() => createEngine(typescript, { nodeStorage: 'object' }));
const native = await loadNativeEngine('typescript');
const accessorOf = await loadSlotAccessorOf('typescript');
const render = (node: AnyUntypedNode): string => native.render(node).toString();
const triviaOf = (node: object) => sidesOf(node);

function secondTypeArgument(source: string): AnyUntypedNode {
	const declaration = ts.parse(source).statements()[0];
	if (declaration === undefined || !ts.is.typeAliasDeclaration(declaration)) throw new Error('expected a type alias');
	const value = declaration.value();
	if (!ts.is.genericType(value)) throw new Error('expected a generic type');
	const second = value.typeArguments()[1];
	if (second === undefined) throw new Error('expected a second type argument');
	return materializeDetached(second, accessorOf);
}

describe('leadingTriviaRenderedWidth on a detached alias envelope', () => {
	it('is zero when only a line gap comes before it', () => {
		const data = secondTypeArgument('type T = A<\n  X,\n  Y,\n>;\n');
		expect(render(data)).toBe('Y');
		expect(leadingTriviaRenderedWidth(data, render, triviaOf, accessorOf)).toBe(0);
	});

	it('is the owned comment and its line break', () => {
		const data = secondTypeArgument('type T = A<\n  X,\n  // c\n  Y,\n>;\n');
		expect(render(data)).toBe('// c\nY');
		expect(leadingTriviaRenderedWidth(data, render, triviaOf, accessorOf)).toBe('// c\n'.length);
	});
});

/**
 * A block owns the comments before its first statement, and the first
 * statement may own more of them: the render prints all of them before the
 * block's first token, so the width spans every one, not only the block's own.
 */
describe('leadingTriviaRenderedWidth through the first-descendant chain', () => {
	it('counts the comments the block and its first statement print before the first token', async () => {
		using py = await createEngine(python, { nodeStorage: 'object' });
		const source = 'if a:\n  # one\n# two\n    # three\n  b\n    # four\n  c\n';
		const replay = await fixtureReplayOf('python');
		const renderPy = (node: AnyUntypedNode): string => replay(node, source);
		const triviaPy = (node: object) => sidesOf(node);
		const statement = py.parse(source).statements()[0];
		if (statement === undefined || !py.is.ifStatement(statement)) throw new Error('expected an if statement');
		const found = statement.$query().$descendants.ofType(py.kinds.Block).at(0);
		if (found === undefined) throw new Error('expected a block');
		const pyAccessorOf = await loadSlotAccessorOf('python');
		const block = materializeDetached(found, pyAccessorOf);
		expect(renderPy(block).startsWith('# one\n# two\n# three\nb')).toBe(true);
		expect(leadingTriviaRenderedWidth(block, renderPy, triviaPy, pyAccessorOf)).toBe('# one\n# two\n# three\n'.length);
	});
});
