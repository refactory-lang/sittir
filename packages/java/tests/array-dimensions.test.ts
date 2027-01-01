import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import java from '../src/index.ts';
import type * as T from '../src/types.ts';

const STORAGES = ['object', 'arena'] as const;
const engines = await Promise.all(
	STORAGES.map(async (nodeStorage) => ({
		nodeStorage,
		engine: await sharedEngine(() => createEngine(java, { nodeStorage })),
		strict: await sharedEngine(() => createEngine(java, { api: 'strict', nodeStorage }))
	}))
);

const spaceless = (text: unknown): string => String(text).replace(/\s+/g, '');

describe.each(engines)('each pair of brackets of an array is a node of its own ($nodeStorage storage)', ({ engine, strict }) => {
	const { build, kinds } = engine;
	const parse = (member: string) => {
		const root = engine.parse(`class C { ${member} }`);
		expect(root.$errors).toHaveLength(0);
		return root;
	};
	const annotation = (name: string) => build.markerAnnotation(name);

	it('a type nests one array type for each pair', () => {
		const one = build.arrayType({ element: 'String' });
		expect(spaceless(one)).toBe('String[]');
		expect(spaceless(build.arrayType({ element: one }))).toBe('String[][]');
		expect(spaceless(build.arrayType({ element: build.arrayType({ element: kinds.IntKeyword, attributes: annotation('A') }), attributes: annotation('B') }))).toBe('int@A[]@B[]');
	});

	it('a name takes one dimension for each pair', () => {
		expect(spaceless(build.dimensions(build.dimension(), build.dimension()))).toBe('[][]');
		expect(spaceless(build.dimensions(build.dimension(annotation('A')), build.dimension()))).toBe('@A[][]');
	});

	it('a type that is read and built again from its parts keeps every pair, each with its own annotations', () => {
		const again = (type: T.ArrayType.Parsed): T.ArrayType.Bound => {
			const element = type.element();
			return build.arrayType({ element: typeof element === 'object' && element.$type === kinds.ArrayType ? again(element) : element, attributes: type.attributes() });
		};
		const [outer] = [...parse('String @A [] [] @B [] f;').$query().$descendants.ofType(kinds.ArrayType)];
		expect(spaceless(again(outer!))).toBe('String@A[][]@B[]');
	});

	it('annotations set on one pair leave the others as they are', () => {
		const [outer] = [...parse('String @A [] @B [] f;').$query().$descendants.ofType(kinds.ArrayType)];
		expect(spaceless(outer!.$with.attributes(annotation('C')))).toBe('String@A[]@C[]');
		const [run] = [...parse('int f @A [] @B [];').$query().$descendants.ofType(kinds.Dimensions)];
		const [first, second] = run!.dimensions();
		expect(spaceless(run!.$with.dimensions(first!.$with.attributes(annotation('C')), second!))).toBe('@C[]@B[]');
	});

	it.each(['String[][] f;', 'String @A [] @B [] f;', 'int f[][], g[], h;', 'int m()[][] { return x; }', 'void m(int a[][], String[]... b) {}', 'Object f = new int[3][4][];', 'Object f = new int[][] { { 1 }, {} };'])(
		'%s comes back from its portable read',
		async (member) => {
			const { read, rebuilt } = await portableOn(strict);
			const root = strict.parse(`class C { ${member} }`);
			expect(root.$errors).toHaveLength(0);
			expect(spaceless(rebuilt(read(root)))).toBe(spaceless(root));
		}
	);
});
