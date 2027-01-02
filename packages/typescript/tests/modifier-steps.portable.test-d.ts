import { expectTypeOf } from 'vitest';
import type { PortableSurface } from '@semmetree/types';
import type { AmbientDeclaration, TypescriptAPI } from '../src/index.ts';

// A kind's modifiers are steps behind its build function, in any order. Each leaves out what no longer goes with it.
declare const ts: PortableSurface<TypescriptAPI>;
const { method, field, property } = ts.build.declaration.member;
const given = { name: 'm', parameters: [], statements: [] } as const;

expectTypeOf(method.private.static(given)).toEqualTypeOf(method.static.private(given));
expectTypeOf(method.async.private.override.static(given)).toEqualTypeOf(method.static.private(given));
method.async.generator({ ...given, $modifiers: ['override'] });
field.static.private.readonly({ name: 'f', attributes: [] });
field.private.optional({ name: 'f', attributes: [] });

// @ts-expect-error async is chosen
void method.async.override.async;
// @ts-expect-error one access level
void method.private.public;
// @ts-expect-error one access level, also with steps between
void method.private.static.async.public;
// @ts-expect-error a field is optional or definite
void field.optional.private.definite;
// @ts-expect-error a definite accessor is no static one, in either order
void property.static.definite;
// @ts-expect-error
void property.definite.static;
property.definite.override.private({ name: 'x', type: 'number', attributes: [] });
// @ts-expect-error a private name is never abstract
void field.abstract.private_name;
// @ts-expect-error a slot the path requires
method.async.static({ name: 'm' });
// @ts-expect-error a slot the path has not
method.async.static({ ...given, label: 'x' });
// @ts-expect-error a reserved word is no name behind a step either
ts.build.declaration.function.async({ name: 'class', parameters: [], statements: [] });
// @ts-expect-error a kind keeps its place in the path
void method.private.signature;

// What stood beneath a path still does.
method.signature.static({ name: 'm', parameters: [] });
method.static.private_name({ ...given, name: 'm' });

// A modifier that a node around the kind writes makes the result that node.
const declared = ts.build.declaration.type.class.ambient({ name: 'C', members: [], attributes: [], typeParameters: [], implements: [] });
expectTypeOf(declared.$type).toEqualTypeOf<AmbientDeclaration.Bound['$type']>();
