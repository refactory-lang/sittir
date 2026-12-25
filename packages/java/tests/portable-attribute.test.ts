import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableOn, sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

const attribute = (path: string, ...args: readonly unknown[]): Record<string, unknown> => ({ $path: 'attribute', path, ...(args.length === 0 ? {} : { arguments: args }) });

const REFUSED: Readonly<Record<string, string>> = { '@a.B': 'attribute.path takes no identifier.qualified' };

const withoutSpace = (text: string): string => text.replace(/\s+/g, '');

describe.each(Object.entries(engines))('an annotation reads as an attribute, a name and its arguments, in %s storage', (_, engine) => {
	it.each([
		['@Override', attribute('Override')],
		['@Size(5)', attribute('Size', { $path: 'literal.number.integer', $value: 5 })],
		['@Size(max = 5)', attribute('Size', { $path: 'argument.named', parameter: 'max', value: { $path: 'literal.number.integer', $value: 5 } })],
		['@A({ x, y })', attribute('A', { $path: 'expression.collection.list', elements: ['x', 'y'] })],
		['@A(@B)', attribute('A', attribute('B'))],
		['@A({ @B, @C })', attribute('A', { $path: 'expression.collection.list', elements: [attribute('B'), attribute('C')] })],
		['@A(b = @B)', attribute('A', { $path: 'argument.named', parameter: 'b', value: attribute('B') })],
		['@a.B', { $path: 'attribute', path: { $path: 'identifier.qualified', name: 'B' } }]
	])('%s', async (source, expected) => {
		const runtime = await portableOn(engine);
		const parsed = engine.parse(`${source} class C {}\n`);
		expect(parsed.$errors).toHaveLength(0);
		const kinds = engine.kinds as unknown as Record<string, number>;
		const [annotation] = [...parsed.$query().$descendants].filter((node) => [kinds.Annotation, kinds.MarkerAnnotation].includes((node as { $type: number }).$type));
		const read = runtime.read(annotation as never) as Record<string, unknown>;
		expect(read).toMatchObject(expected);
		expect(withoutSpace(runtime.rebuilt(read))).toBe(withoutSpace(REFUSED[source] ?? source));
	});
});
