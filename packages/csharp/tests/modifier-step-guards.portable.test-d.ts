import { expectTypeOf } from 'vitest';
import type { PortableSurface } from '@semmetree/types';
import type * as V from '@semmetree/types/vocabulary';
import type { CsharpAPI } from '../src/index.ts';
import type { CsharpMap } from '../src/portable/map.ts';

// `protected` is a level of its own, and behind `private` the narrower one.
declare const csharp: PortableSurface<CsharpAPI>['is'];
const { method } = csharp.declaration.member;
type Method = V.Read<CsharpMap, 'declaration.member.method'> | V.Read<CsharpMap, 'declaration.member.method.protected'> | V.Read<CsharpMap, 'declaration.member.method.private.protected'>;

export function protectedStandsForTheLevelItNarrows(one: Method, other: Method) {
	if (method.private.async.protected(one)) expectTypeOf(one.$path).toEqualTypeOf<'declaration.member.method.private.protected'>();
	if (method.async.protected(other)) expectTypeOf(other.$path).toEqualTypeOf<'declaration.member.method.protected'>();
}

// @ts-expect-error one access level
void method.protected.async.private;
// No getter keeps `public` alone, so what it lists is asked of the paths beneath.
void csharp.declaration.member.accessor.getter.readonly.public.internal;
