/**
 * Type-level pins for `c.is(flag)`: the flags a view's element type takes are
 * those its kind declares, the values its path keeps among them (`public`, and
 * `public.restricted` for the narrower one), a union takes only the flags every member declares,
 * and a flag that depends on the node's context is not one of them. The test
 * imports no portable module: the grammar package carries the flags.
 *
 * Compile-time only: `pnpm --filter @semmetree/rust type-check`.
 */

import type { ModifierNameOf, View } from '@semmetree/types';
import type * as T from '../src/types.ts';
import rust from '../src/index.ts';
import { createEngine } from '@semmetree/common';

type Access = 'extern' | 'private' | 'public' | 'public.internal' | 'public.restricted';
type Equals<A, B> = (<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2 ? true : false;
function expectTrue<_T extends true>(): void {}

const engine = await createEngine(rust);
const fns = engine.parse('async fn a() {}').$query().$descendants.ofType(engine.kinds.FunctionItem);
declare const items: View<T.FunctionItem.Parsed | T.TraitItem.Parsed>;

export function flags(): unknown[] {
	expectTrue<Equals<ModifierNameOf<T.FunctionItem.Parsed>, 'async' | 'const' | 'unsafe' | Access>>();
	expectTrue<Equals<ModifierNameOf<T.MethodDeclaration.Parsed>, 'async' | 'const' | 'unsafe' | 'default' | 'static' | Access>>();
	expectTrue<Equals<ModifierNameOf<T.FunctionItem.Parsed | T.TraitItem.Parsed>, 'unsafe' | Exclude<Access, 'extern'>>>();
	expectTrue<Equals<ModifierNameOf<T.Block.Parsed>, never>>();
	return [
		[...fns.where((c) => c.is('async'))],
		[...fns.where((c) => c.is('const').and(c.name.eq('a')).not())],
		[...items.where((c) => c.is('unsafe'))],
		[...items.where((c) => c.is('public').and(c.is('public.restricted').not()))],
		// @ts-expect-error a flag the kind does not declare
		[...fns.where((c) => c.is('mutable'))],
		// @ts-expect-error static is a value of a method's path, not of a function's
		[...fns.where((c) => c.is('static'))],
		// @ts-expect-error over a union, only the flags every member declares
		[...items.where((c) => c.is('async'))]
	];
}
