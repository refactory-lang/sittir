import { describe, expect, it } from 'vitest';
import typescript from '@semmetree/typescript';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';

const runtime = await portableOn(await sharedEngine(() => createEngine(typescript, { api: 'strict' })));
type Read = { readonly $path: string; readonly [member: string]: unknown };
const firstOf = (source: string): Read => ((runtime.read(runtime.engine.parse(source)) as Read).statements as readonly Read[])[0]!;

describe('a list slot that keeps an empty container apart from a missing one', () => {
	it('reads as absent when its container is missing', () => {
		const read = firstOf('if (a) {}');
		expect(read.$path).toBe('statement.if');
		expect(read).not.toHaveProperty('alternative');
	});

	it('reads as the empty list when its container is there and holds nothing', () => {
		expect(firstOf('if (a) {} else {}')).toMatchObject({ $path: 'statement.if', alternative: [] });
	});

	it('reads its item when another route holds one', () => {
		expect(firstOf('if (a) {} else x;')).toMatchObject({ $path: 'statement.if', alternative: ['x'] });
	});

	it('reads as absent in a nested node whose container is missing', () => {
		const [inner] = firstOf('if (a) {} else if (b) {}').alternative as readonly Read[];
		expect(inner!.$path).toBe('statement.if');
		expect(inner).not.toHaveProperty('alternative');
	});

	it('leaves a slot no route stamps reading as the empty list', () => {
		expect(firstOf('{}')).toMatchObject({ $path: 'statement.block', statements: [] });
	});
});

describe('a slot that holds a node whose text nobody can render any more', () => {
	it('is not read as holding nothing', async () => {
		const engine = await createEngine(typescript, { api: 'strict', nodeStorage: 'object' });
		const { build, is } = engine;
		const [bare, called] = [build.newExpression({ callee: build.identifier('A') }), build.newExpression({ callee: build.identifier('A'), arguments: build.arguments(build.identifier('b')) })];
		const { construct } = is.portable.expression.call;
		const answers = () => [bare, called].map((node) => [construct(node), construct.bare(node)]);
		expect(answers()).toEqual([[true, true], [true, false]]);
		engine.dispose();
		expect(answers()).toEqual([[true, true], [true, false]]);
	});
});
