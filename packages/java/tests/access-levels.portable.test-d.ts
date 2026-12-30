import type * as V from '../../types/src/vocabulary/index.ts';
import type { JavaMap } from '../src/portable/map.ts';
import type { portableBuild } from '../src/portable/build.ts';

type Lacks<P extends keyof V.Paths<JavaMap>> = V.Paths<JavaMap>[P] extends { readonly $missing: unknown } ? true : false;

export const union: Lacks<'declaration.member.field.protected.internal'> = false;
export const intersection: Lacks<'declaration.member.field.private.protected'> = true;
export const internal: Lacks<'declaration.member.field.public.internal'> = true;

declare const build: typeof portableBuild;
export const written = build.declaration.member.field.protected.internal({ attributes: [], type: 'int', declarators: [{ $path: 'declaration.variable', name: 'x', dimensions: [] }] });
// @ts-expect-error java has no word for a level open to subclasses alone
build.declaration.member.field.protected({ attributes: [], type: 'int', declarators: [{ $path: 'declaration.variable', name: 'x', dimensions: [] }] });
// @ts-expect-error java has no level that only its package's subclasses see
export const lacksIntersection = build.declaration.member.field.private.protected;
// @ts-expect-error java writes no word for its package-wide level
export const lacksInternal = build.declaration.member.field.public.internal;
