import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Engine } from '@sittir/types';
import rust, { type RustAPI } from '../../rust/src/index.ts';
import { withDraft } from '../src/with-draft.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
describe.each(['object', 'arena'] as const)('the comments of an edited node in %s storage', (nodeStorage) => {
	let engine: Engine<RustAPI>;
	beforeAll(async () => void (engine = await rust.createEngine({ nodeStorage })));
	afterAll(() => engine.dispose());

	const block = (): any => (engine.parse('fn f() {\n    vprintf(fmt)\n    // CHECK\n}\n') as any).statements()[0].body();
	const trailing = (node: any): string[] => node.$trivia.trailing().filter((entry: unknown) => typeof entry === 'object').map((entry: unknown) => String(entry).trim());
	const g = (): any => engine.build.identifier('g');

	it('are those it was read with, while it stands alone', () => {
		expect(trailing(block().trailingExpression().$with.function(g()))).toEqual(['// CHECK']);
	});

	const inHolder: readonly (readonly [string, () => any])[] = [
		['by a setter', () => { const node = block(); return node.$with.trailingExpression(node.trailingExpression().$with.function(g())); }],
		['by a draft', () => withDraft(block(), (draft: any) => (draft.trailingExpression.function = g()))]
	];

	it.each(inHolder)('are printed where %s placed it in another node', (_, place) => {
		expect(String(place())).toBe('{\n    g(fmt)\n    // CHECK\n}');
	});

	const expected = nodeStorage === 'arena' ? it.fails : it;
	expected.each(inHolder)('are read where %s placed it in another node', (_, place) => {
		expect(trailing(place().trailingExpression())).toEqual(['// CHECK']);
	});
});
