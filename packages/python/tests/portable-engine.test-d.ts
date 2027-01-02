import { describe, expectTypeOf, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import type { ParseOptions, PortableCarry, Rendered, WithFeatures } from '@semmetree/types';
import type { CommentStructure, Read, ReadOf } from '@semmetree/types/vocabulary';
import typescript from '@semmetree/typescript';
import python from '../src/index.ts';
import type { PortableIs, PortableKinds } from '../src/portable/index.ts';
import type { PythonMap } from '../src/portable/map.ts';
import type * as T from '../src/types.ts';

describe('the portable surface', async () => {
	const engine = await createEngine(python, { api: 'portable' });
	const strict = await createEngine(python, { api: 'strict' });
	const other = await createEngine(typescript, { api: 'strict' });
	const typescriptPortable = await createEngine(typescript, { api: 'portable' });

	it('builds a path through its own function, which takes the slots the path has', () => {
		expectTypeOf(engine.build.declaration.member.accessor.getter({ name: 'x', statements: ['pass'] })).toExtend<T.PythonNode>();
		// @ts-expect-error a getter has no condition
		engine.build.declaration.member.accessor.getter({ name: 'x', statements: ['pass'], condition: 'a' });
		// @ts-expect-error python has no path `declaration.enum.member`
		void engine.build.declaration.enum.member;
	});

	it('parses source into the whole file as the map types it', () => {
		expectTypeOf(engine.parse).toEqualTypeOf<(source: string | Uint8Array, options?: ParseOptions) => Read<PythonMap, 'file'>>();
		expectTypeOf(engine.parse('').$trivia?.inner).toEqualTypeOf<readonly CommentStructure[] | undefined>();
	});

	it('takes a comment structure only at a path a comment has', () => {
		engine.build.file({ statements: [], $trivia: { inner: [{ $path: 'comment.line', $value: 'a' }] } });
		// @ts-expect-error no comment has this path, so no build could write it
		engine.build.file({ statements: [], $trivia: { inner: [{ $path: 'comment.typo', $value: 'a' }] } });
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
		expectTypeOf(engine.is).toExtend<PortableIs>();
		expectTypeOf(engine.kinds).toEqualTypeOf<PortableKinds>();
	});

	it("narrows a structure on the surface, and not through the language's own guards", () => {
		const [item] = engine.parse('').statements ?? [];
		if (item !== undefined && engine.is.statement.return(item)) expectTypeOf(item.$path).toEqualTypeOf<'statement.return'>();
		// @ts-expect-error the language's own guards take no structure
		python.is.portable.statement.return({ $path: 'statement.return' });
	});

	it("keeps another language's structure in a true branch, since a structure answers by its $path", () => {
		const test = (value: { readonly $path: 'declaration.type.struct' } | { readonly $path: 'statement.return' }) => {
			if (engine.is.declaration.type(value)) expectTypeOf(value.$path).toEqualTypeOf<'declaration.type.struct'>();
			else expectTypeOf(value.$path).toEqualTypeOf<'statement.return'>();
		};
		void test;
	});

	it('narrows a structure whose $path is open, rather than ruling the true branch out', () => {
		const test = (value: { readonly $path: `declaration.${string}` }) => {
			if (engine.is.declaration.type(value)) {
				expectTypeOf(value).not.toBeNever();
				expectTypeOf(value.$path).toExtend<`declaration.${string}`>();
			}
		};
		void test;
	});

	it('rules out of a true branch a member whose $path cannot be one the guard holds for', () => {
		const test = (value: { readonly $path: 'expression.call'; readonly callee: string } | { readonly $path: `literal.${string}` }) => {
			if (engine.is.expression.call(value)) expectTypeOf(value.callee).toEqualTypeOf<string>();
		};
		void test;
	});

	it('keeps in a true branch every member whose $path might be one the guard holds for', () => {
		const test = (
			union: { readonly $path: 'expression.call.construct' | 'literal.number.integer'; readonly callee: string },
			open: { readonly $path: `expression.${string}.construct`; readonly callee: string },
			apart: { readonly $path: 'expression.call'; readonly callee: string } | { readonly $path: `expression.unary.${string}` }
		) => {
			if (engine.is.expression.call(union)) expectTypeOf(union.callee).toEqualTypeOf<string>();
			if (engine.is.expression.call(open)) expectTypeOf(open.callee).toEqualTypeOf<string>();
			if (engine.is.expression.call(apart)) expectTypeOf(apart.callee).toEqualTypeOf<string>();
		};
		void test;
	});

	it('compares no segment that an interpolation can stretch over a dot', () => {
		const test = (value: { readonly $path: `declaration${string}.method.${string}`; readonly body: string }) => {
			if (engine.is.declaration.member.method.class(value)) expectTypeOf(value.body).toEqualTypeOf<string>();
		};
		void test;
	});

	it("is the engine the language's own createEngine makes", async () => {
		expectTypeOf(await python.createEngine({ api: 'portable' })).toEqualTypeOf<typeof engine>();
		expectTypeOf(await python.createEngine({ api: 'strict' })).toEqualTypeOf<typeof strict>();
		// @ts-expect-error python indents with spaces or tabs
		void python.createEngine({ api: 'portable', render: { layout: { indent: 'x' } } });
	});

	it('becomes the surface of any language with the features it has, and of no other', () => {
		expectTypeOf(engine.withFeatures<{ classes: true }>()).toEqualTypeOf<WithFeatures<{ classes: true }>>();
		expectTypeOf(typescriptPortable.withFeatures<{ classes: true }>()).toEqualTypeOf<WithFeatures<{ classes: true }>>();
		// @ts-expect-error python has no structs
		void engine.withFeatures<{ structs: true }>();
		// @ts-expect-error no feature is named so
		void engine.withFeatures<{ clases: true }>();
	});

	it('has none of the low-level surfaces', () => {
		// @ts-expect-error a portable surface has no low-level kind types
		void engine.types;
		// @ts-expect-error a portable surface reads no file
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
