import type { PortableSurface } from '@semmetree/types';
import type { PythonAPI } from '../../packages/python/src/index.ts';
import type { ir as pythonIr } from '../../packages/python/src/ir.ts';
import type { RustAPI } from '../../packages/rust/src/index.ts';
import type { ir as rustIr } from '../../packages/rust/src/ir.ts';

// A slot that holds a narrower form of a qualified name takes the name built from its parts, in both APIs.
declare const rs: PortableSurface<RustAPI>;
declare const py: PortableSurface<PythonAPI>;
declare const r: typeof rustIr;
declare const p: typeof pythonIr;
declare const parts: readonly [string, string, ...string[]];

// Rust: the last name of a type's path is no `super`, and a path in an expression may end with it.
rs.build.declaration.variable({ name: 'x', type: rs.build.identifier('a', 'B') });
rs.build.declaration.variable({ name: 'x', type: rs.build.identifier('crate', 'a', 'B') });
rs.build.declaration.variable({ name: 'x', type: rs.build.identifier(rs.build.identifier('a'), 'B') });
rs.build.declaration.variable({ name: 'x', value: rs.build.identifier('a', 'super') });
rs.build.expression.call.qualified({ callee: rs.build.identifier('crate', 'a', 'b'), arguments: [] });
rs.build.expression.call.qualified({ callee: rs.build.identifier(...parts), arguments: [] });
// @ts-expect-error
rs.build.declaration.variable({ name: 'x', type: rs.build.identifier('a', 'super') });
rs.build.declaration.variable({ name: 'x', type: rs.build.identifier.qualified({ qualifier: 'a', name: 'B' }) });
rs.build.declaration.variable({ name: 'x', type: rs.build.identifier.qualified({ qualifier: rs.build.identifier('a', 'b'), name: 'C' }) });
// @ts-expect-error
rs.build.declaration.variable({ name: 'x', type: rs.build.identifier.qualified({ qualifier: 'a', name: 'super' }) });
r.typeItem({ name: 'T', value: r.identifier('a', 'B') });
// @ts-expect-error
r.typeItem({ name: 'T', value: r.identifier('a', 'super') });

// Python: a decorator's path and a mapping's key have two names at least.
py.build.attribute({ path: py.build.identifier('a', 'b') });
py.build.attribute({ path: py.build.identifier('a', 'b', 'c') });
py.build.attribute({ path: py.build.identifier(py.build.identifier('a'), 'b') });
py.build.attribute({ path: py.build.identifier.qualified({ qualifier: 'a', name: 'b' }) });
py.build.attribute({ path: py.build.identifier.qualified({ qualifier: py.build.identifier('a', 'b'), name: 'c' }) });
py.build.pattern.element.pair({ key: py.build.identifier('a', 'b'), value: 1 });
// @ts-expect-error
py.build.attribute({ path: py.build.identifier.qualified({ name: 'a' }) });
p.decorator(p.identifier('a', 'b'));
p.decorator(p.identifier(p.identifier('a'), 'b', 'c'));
p.decorator(p.dottedName('a.b'));
// @ts-expect-error
p.decorator(p.dottedName({ name: 'a' }));
