import { expectTypeOf } from 'vitest';
import type { PortableSurface } from '@semmetree/types';
import type * as V from '@semmetree/types/vocabulary';
import type { FunctionItem, RustAPI, UnionItem } from '../src/index.ts';
import type { RustMap } from '../src/portable/map.ts';

// A narrower value is a step once its wider one is chosen, wherever that was.
declare const rust: PortableSurface<RustAPI>['is'];
const { function: fn } = rust.declaration;
type Restricted = V.Read<RustMap, 'declaration.function.public.restricted'>;
type Function = Restricted | V.Read<RustMap, 'declaration.function'>;

export function aNarrowerValueFollowsItsWiderOne(one: Function, other: Function, node: FunctionItem.Parsed | UnionItem.Parsed) {
	if (fn.public.restricted.async(one)) expectTypeOf(one.$path).toEqualTypeOf<'declaration.function.public.restricted'>();
	if (fn.public.async.restricted(other)) expectTypeOf(other.$path).toEqualTypeOf<'declaration.function.public.restricted'>();
	if (!fn.async.public.restricted(node)) expectTypeOf(node).toEqualTypeOf<FunctionItem.Parsed | UnionItem.Parsed>();
	else expectTypeOf(node).toExtend<FunctionItem.Parsed>();
}

// @ts-expect-error restricted narrows public, which isn't chosen
void fn.async.restricted;
// @ts-expect-error one access level
void fn.public.async.private;
// @ts-expect-error a union has no such modifier
void rust.declaration.type.union.async;
