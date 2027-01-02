import { expectTypeOf } from 'vitest';
import type { PortableSurface } from '@semmetree/types';
import type { RustAPI } from '../src/index.ts';

// A narrower value of a fact is a step behind its wider one, and asks for what its path asks for.
declare const rs: PortableSurface<RustAPI>;
const given = { name: 'f', parameters: [], statements: [] } as const;
const { function: fn } = rs.build.declaration;

expectTypeOf(fn.async.public.restricted({ ...given, path: 'super' })).toEqualTypeOf(fn.public.restricted({ ...given, path: 'super' }));
expectTypeOf(fn.public.extern(given).$type).toEqualTypeOf(fn.extern.public(given).$type);
fn.public.const.internal(given);

// @ts-expect-error restricted stands behind public
void fn.restricted;
// @ts-expect-error restricted needs its path
fn.async.public.restricted(given);
// @ts-expect-error a public function is not private, whatever narrows it
void fn.public.internal.private;
// @ts-expect-error one narrower value
void fn.public.internal.restricted;

// A macro call with its semicolon is a statement.
expectTypeOf(rs.build.expression.call.macro.terminated({ callee: 'f', arguments: { $path: 'macro.group.paren', tokens: [] } }).$type).toEqualTypeOf(rs.build.expression.call.macro({ callee: 'f', arguments: { $path: 'macro.group.paren', tokens: [] }, $modifiers: ['terminated'] }).$type);
