import { expectTypeOf } from 'vitest';
import type { PortableSurface } from '@semmetree/types';
import type * as V from '@semmetree/types/vocabulary';
import type { CsharpAPI } from '../../packages/csharp/src/index.ts';
import type { GoAPI } from '../../packages/go/src/index.ts';
import type { JavaAPI, JavaMap } from '../../packages/java/src/index.ts';
import type { PythonAPI } from '../../packages/python/src/index.ts';
import type { RustAPI } from '../../packages/rust/src/index.ts';
import type { TypescriptAPI } from '../../packages/typescript/src/index.ts';

// A portable slot takes the leaf node a portable builder returns, as it takes the leaf's text.
declare const ts: PortableSurface<TypescriptAPI>;
declare const py: PortableSurface<PythonAPI>;
declare const rs: PortableSurface<RustAPI>;
declare const go: PortableSurface<GoAPI>;
declare const cs: PortableSurface<CsharpAPI>;
declare const jv: PortableSurface<JavaAPI>;
declare const some: string;

const name = ts.build.identifier('a');
ts.build.expression.call({ callee: name, arguments: [name, ts.build.literal.number.integer({ $value: 1 })] });
ts.build.statement.return({ expression: { $path: 'expression.call', callee: name, arguments: [] } });
py.build.expression.call({ callee: py.build.identifier('a'), arguments: [py.build.identifier('b')] });
rs.build.expression.call({ callee: rs.build.identifier('a'), arguments: [] });
rs.build.declaration.variable({ name: rs.build.identifier('x'), type: rs.build.identifier('T') });
go.build.expression.call({ callee: go.build.identifier('a'), arguments: [], typeArguments: [] });
cs.build.statement.return({ expression: cs.build.identifier('a') });
jv.build.declaration.parameter({ type: jv.build.identifier('A'), name: jv.build.identifier('x') });
jv.build.statement.return({ expression: jv.build.literal.number.integer({ $value: 1 }) });

// A leaf of a kind the slot doesn't hold is refused.
// @ts-expect-error
jv.build.declaration.parameter({ type: 'A', name: jv.build.literal.number.integer({ $value: 1 }) });

// So is one whose text is a reserved word of the slot. A text that isn't known passes.
ts.build.expression.member({ object: 'a', property: ts.build.identifier('class') });
ts.build.expression.call({ callee: ts.build.identifier(some), arguments: [] });
// @ts-expect-error
ts.build.expression.call({ callee: ts.build.identifier('class'), arguments: [] });
// @ts-expect-error
ts.build.statement.return({ expression: { $path: 'expression.call', callee: 'f', arguments: [ts.build.identifier('class')] } });
// @ts-expect-error
rs.build.expression.call({ callee: rs.build.identifier('fn'), arguments: [] });

// A read holds no leaf of a builder.
type NameRead = V.Read<JavaMap, 'declaration.parameter'>['name'];
expectTypeOf<Extract<NameRead, ReturnType<typeof jv.build.identifier.simple>>>().toBeNever();
