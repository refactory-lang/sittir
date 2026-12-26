import { describe, expect, it } from 'vitest';
import type { AnyUntypedNode } from '@sittir/types';
import rust from '../../rust/src/index.ts';
import { engineOf, inEngine, type EngineHandle } from '../src/engine-scope.ts';
import { rebuilt as rebuiltIn } from '../src/utils.ts';
import { withMembers as withMethods } from './support/members.ts';
import { detach, liveHandle, triviaFacts } from './support/fake-engine.ts';

const COMMENT = 9;

function engineHandle(label: string): EngineHandle {
	return liveHandle({
		render: () => label,
		trivia: triviaFacts((text) => withMethods({ $type: COMMENT, $text: text } as AnyUntypedNode))
	});
}

function builtIn(handle: EngineHandle, node: Record<string, unknown> = { $type: 1, $text: 'x' }): AnyUntypedNode {
	return inEngine(handle, () => withMethods(node as unknown as AnyUntypedNode));
}

type Methods = {
	$engine?(): unknown;
	$render(): string;
	$with: { x(): AnyUntypedNode & Methods };
};
const methods = (node: AnyUntypedNode): AnyUntypedNode & Methods => node as AnyUntypedNode & Methods;

describe('a node and its engine', () => {
	it('is stamped with the handle in scope', () => {
		const a = engineHandle('a');
		const node = methods(builtIn(a));
		expect(node.$engine?.()).toBe(a.current);
	});

	it('carries no engine outside a scope, so it cannot render', () => {
		const node = methods(withMethods({ $type: 1, $text: 'x' } as AnyUntypedNode));
		expect(node.$engine).toBeUndefined();
		expect(() => node.$render()).toThrow(/no engine.*engine\.render\(node\)/);
	});

	it('renders through its engine, not the supplied facts', () => {
		const node = methods(builtIn(engineHandle('a')));
		expect(node.$render()).toBe('a');
	});

	it('names engine.render(node) when its engine is disposed, and leaves other engines alone', () => {
		const a = engineHandle('a');
		const b = engineHandle('b');
		const nodeA = methods(builtIn(a));
		const nodeB = methods(builtIn(b));
		const identity = detach(a);
		expect(nodeA.$engine?.()).toBe(identity);
		expect(() => nodeA.$render()).toThrow(/engine disposed.*engine\.render\(node\)/);
		expect(nodeB.$render()).toBe('b');
	});

	it('rebuilds a $with setter under its own engine, whatever scope calls it', () => {
		const a = engineHandle('a');
		const b = engineHandle('b');
		const node: AnyUntypedNode & Methods = methods(
			builtIn(a, {
				$type: 1,
				$text: 'x',
				$with: { x: () => rebuiltIn(node, a, () => withMethods({ $type: 2, $text: 'y' } as AnyUntypedNode)) }
			})
		);
		const rebuilt = inEngine(b, () => node.$with.x());
		expect(methods(rebuilt).$engine?.()).toBe(a.current);
	});

	it.each(['object', 'arena'] as const)('builds a comment from the text an edit gives under its own engine, whatever scope makes the edit, in %s storage', async (nodeStorage) => {
		using a = await rust.createEngine({ nodeStorage });
		using b = await rust.createEngine({ nodeStorage });
		const node = a.build.expressionStatement(a.build.identifier('x'));
		const made = inEngine(engineOf(b.build.identifier('y')) as unknown as EngineHandle, () => node.$trivia.with({ leading: ['// x'] }));
		const [entry] = made.$trivia.leading();
		expect([engineOf(entry as object) === engineOf(node), String(entry).trimEnd()]).toEqual([true, '// x']);
	});

	it.each(['object', 'arena'] as const)('refuses an edit once its engine is disposed, in %s storage', async (nodeStorage) => {
		const engine = await rust.createEngine({ nodeStorage });
		const node = engine.build.expressionStatement(engine.build.identifier('x'));
		engine.dispose();
		expect(() => node.$trivia.with({ leading: ['// x'] })).toThrow(/engine disposed/);
		expect(() => node.$update((draft) => void draft.$trivia.with({ leading: ['// x'] }))).toThrow(/engine disposed/);
	});
});
