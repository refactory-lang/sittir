import { expectTypeOf } from 'vitest';
import type { PortableSurface } from '@semmetree/types';
import type * as V from '@semmetree/types/vocabulary';
import type { FormalParameter, JavaAPI, JavaMap } from '../../packages/java/src/index.ts';

// A portable build refuses a reserved word by type wherever the language's builder refuses it when it is called.
declare const jv: PortableSurface<JavaAPI>;
declare const some: string;
declare const maybeReserved: 'ok' | 'class';
const { build } = jv;

// On its own, as a text or as a structure.
build.identifier('ok');
build.identifier(some);
build.identifier({ $value: 'ok' });
// @ts-expect-error
build.identifier('class');
// @ts-expect-error
build.identifier(maybeReserved);
// @ts-expect-error
build.identifier({ $value: 'class' });
// @ts-expect-error
build.identifier({ $path: 'identifier', $value: 'class' });
// @ts-expect-error
build.identifier.simple('class');

// As one of several names.
build.identifier('a', 'B');
build.identifier(some, 'B');
// @ts-expect-error
build.identifier('class', 'Name');
// @ts-expect-error
build.identifier('a', 'class');
// @ts-expect-error
build.identifier('a', 'class', 'B');
declare const reservedLast: readonly ['a', 'class'];
// @ts-expect-error
build.identifier(...reservedLast);

// In a structure, at any depth, with its path, a path's short form or none.
expectTypeOf(build.declaration.parameter({ type: 'A', name: 'x' })).toEqualTypeOf<FormalParameter.Bound>();
build.declaration.parameter({ type: 'int', name: some });
build.identifier.qualified({ qualifier: 'a', name: 'B' });
// @ts-expect-error
build.declaration.parameter({ type: 'A', name: 'class' });
// @ts-expect-error
build.declaration.parameter({ type: 'class', name: 'x' });
// @ts-expect-error
build.declaration.parameter({ type: 'A', name: { $path: 'identifier.simple', $value: 'class' } });
// @ts-expect-error
build.declaration.parameter({ type: 'A', name: { $path: 'identifier', $value: 'class' } });
// @ts-expect-error
build.declaration.parameter({ type: { $path: 'identifier.qualified', qualifier: 'class', name: 'B' }, name: 'x' });
// @ts-expect-error
build.declaration.parameter({ type: { $path: 'identifier.qualified', qualifier: { $path: 'identifier.qualified', qualifier: 'a', name: 'class' }, name: 'B' }, name: 'x' });
// @ts-expect-error
build.identifier.qualified({ qualifier: 'class', name: 'B' });
// @ts-expect-error
build.identifier.qualified({ $path: 'identifier.qualified', qualifier: 'a', name: 'class' });
// @ts-expect-error
build.statement.return({ expression: { $path: 'expression.call', callee: 'f', arguments: ['ok', 'class'] } });
// @ts-expect-error
build.statement.block({ statements: [{ $path: 'statement.return', expression: 'x' }, { $path: 'statement.return', expression: 'class' }] });

// Where a value may be one of several, refused when one of them is a word there.
declare const oneOrList: 'ok' | readonly ['class'];
// @ts-expect-error
build.expression.call({ callee: 'f', arguments: oneOrList });
declare const textOrList: 'ok' | readonly ['fine', string];
build.expression.call({ callee: 'f', arguments: textOrList });
declare const either: { type: 'A'; name: 'ok' } | { type: 'A'; name: 'class' };
// @ts-expect-error
build.declaration.parameter(either);
declare const both: { type: 'A'; name: 'ok' } | { type: 'A'; name: 'fine' };
build.declaration.parameter(both);

// A word that is a text of another kind is no name there.
build.statement.return({ expression: { $path: 'literal.string', elements: ['class'] } });
build.statement.return({ expression: 'this' });
// @ts-expect-error a structure of a plain name says it is a name, and `this` is none
build.statement.return({ expression: { $path: 'identifier.simple', $value: 'this' } });

// What was refused before stays refused, and what was taken stays taken.
// @ts-expect-error an unknown key
build.declaration.parameter({ type: 'A', name: 'x', nope: 1 });
// @ts-expect-error an unknown key below the top
build.declaration.parameter({ type: { $path: 'identifier.qualified', qualifier: 'a', name: 'B', nope: 1 }, name: 'x' });
// @ts-expect-error a slot left out
build.declaration.parameter({ type: 'A' });
// @ts-expect-error another path
build.declaration.parameter({ $path: 'identifier.qualified', type: 'A', name: 'x' });
// @ts-expect-error nothing given
build.declaration.parameter();
build.declaration.parameter({ type: build.identifier('a', 'B'), name: 'x' });
declare const read: V.Read<JavaMap, 'declaration.parameter'>;
build.declaration.parameter(read);
declare const input: Parameters<typeof build.declaration.parameter>[0];
build.declaration.parameter(input);
declare const open: any;
build.declaration.parameter(open);
build.declaration.parameter({ type: open, name: 'x' });
expectTypeOf<Parameters<typeof build.declaration.parameter>[0]>().not.toBeAny();
const wrapped = (name: string) => build.declaration.parameter({ type: 'A', name });
wrapped('x');
[{ type: 'A', name: 'x' }].map(build.declaration.parameter);

// However deep the structure is.
build.statement.return({ expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: 'ok' } } } } } } } } } } } } } } } } } } } } } } } } } } } } } } });
// @ts-expect-error
build.statement.return({ expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: { $path: 'expression.parenthesized', expression: 'class' } } } } } } } } } } } } } } } } } } } } } } } } } } } } } } });
build.statement.return({ expression: { $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: ['ok'] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] } });
// @ts-expect-error
build.statement.return({ expression: { $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: [{ $path: 'expression.call', callee: 'f', arguments: ['class'] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] }] } });
