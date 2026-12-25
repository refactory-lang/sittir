import { describe, expectTypeOf, it } from 'vitest';
import { createEngine } from '@sittir/common';
import type { ParseOptions, PortableCarry, Rendered } from '@sittir/types';
import type { File, ReadOf } from '@sittir/types/vocabulary';
import typescript from '@sittir/typescript';
import python from '../src/index.ts';
import type { PortableIs, PortableKinds } from '../src/portable/index.ts';
import type { PythonMap } from '../src/portable/map.ts';
import type * as T from '../src/types.ts';

describe('the portable engine', async () => {
	const engine = await createEngine(python, { api: 'portable' });
	const strict = await createEngine(python, { api: 'strict' });
	const other = await createEngine(typescript, { api: 'strict' });

	it('builds a path through its own function, which takes the slots the path has', () => {
		expectTypeOf(engine.build.declaration.member.accessor.getter({ name: 'x', statements: ['pass'] })).toExtend<T.PythonNode>();
		// @ts-expect-error a getter has no condition
		engine.build.declaration.member.accessor.getter({ name: 'x', statements: ['pass'], condition: 'a' });
		// @ts-expect-error python has no path `declaration.enum.member`
		void engine.build.declaration.enum.member;
	});

	it('parses source into the whole file as the map types it', () => {
		expectTypeOf(engine.parse).toEqualTypeOf<(source: string | Uint8Array, options?: ParseOptions) => File<PythonMap>>();
	});

	it("projects a node of its language, and reports each node it keeps", () => {
		const read = engine.project(strict.parse(''), (node, carry) => {
			expectTypeOf(node.$type).toBeNumber();
			expectTypeOf(carry).toEqualTypeOf<PortableCarry>();
		});
		expectTypeOf(read).toEqualTypeOf<ReadOf<PythonMap> | T.PythonNode>();
		// @ts-expect-error a python engine projects no typescript node
		engine.project(other.parse(''));
	});

	it('renders and tests nodes of its language, and carries its kinds and guards', () => {
		expectTypeOf(engine.render(strict.parse(''))).toEqualTypeOf<Rendered>();
		expectTypeOf(engine.is).toEqualTypeOf<PortableIs>();
		expectTypeOf(engine.kinds).toEqualTypeOf<PortableKinds>();
	});

	it("is the engine the language's own createEngine makes", async () => {
		expectTypeOf(await python.createEngine({ api: 'portable' })).toEqualTypeOf<typeof engine>();
		expectTypeOf(await python.createEngine({ api: 'strict' })).toEqualTypeOf<typeof strict>();
		// @ts-expect-error python indents with spaces or tabs
		void python.createEngine({ api: 'portable', render: { layout: { indent: 'x' } } });
	});

	it('has none of the low-level surfaces', () => {
		// @ts-expect-error a portable engine has no low-level kind types
		void engine.types;
		// @ts-expect-error a portable engine reads no file
		void engine.read;
	});
});

it('takes the options every engine takes, and no other', () => {
	void createEngine(python, { api: 'portable', nodeStorage: 'object', verifyStructure: 'runtime', render: { layout: { indent: '\t' } }, intercept: [] });
	// @ts-expect-error python indents with spaces or tabs
	void createEngine(python, { api: 'portable', render: { layout: { indent: 'x' } } });
	// @ts-expect-error an engine takes no `carried`
	void createEngine(python, { api: 'portable', carried: () => undefined });
});
