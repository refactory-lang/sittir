import type { PortableSurface } from '@semmetree/types';
import type { CsharpAPI } from '../../packages/csharp/src/index.ts';
import type { GoAPI } from '../../packages/go/src/index.ts';
import type { PythonAPI } from '../../packages/python/src/index.ts';
import type { RustAPI } from '../../packages/rust/src/index.ts';
import type { TypescriptAPI } from '../../packages/typescript/src/index.ts';

// Which words a place refuses is the language's own: a build refuses by type the words its builder refuses there, and takes the others.
declare const ts: PortableSurface<TypescriptAPI>;
declare const py: PortableSurface<PythonAPI>;
declare const rs: PortableSurface<RustAPI>;
declare const go: PortableSurface<GoAPI>;
declare const cs: PortableSurface<CsharpAPI>;

// TypeScript: any word is a property's name, and none is the first name.
ts.build.identifier('a', 'class');
ts.build.identifier('a', 'class', 'b');
ts.build.identifier('class');
ts.build.expression.member({ object: 'a', property: 'class' });
// @ts-expect-error
ts.build.identifier('class', 'a');
// @ts-expect-error
ts.build.expression.member({ object: 'class', property: 'a' });
// @ts-expect-error
ts.build.expression.call({ callee: 'class', arguments: [] });

// Names spread from a list are checked at each length it may have: a word may be a name on its own where it is no first name.
declare const aloneOrTwo: readonly ['class'] | readonly ['a', 'b'];
declare const oneOrReserved: readonly ['a'] | readonly ['class', 'b'];
ts.build.identifier(...aloneOrTwo);
// @ts-expect-error
ts.build.identifier(...oneOrReserved);
// @ts-expect-error
py.build.identifier(...aloneOrTwo);

// A word that stands for a form of its own is no name.
ts.build.clause.case.switch({ labels: ['default'], statements: [] });
// @ts-expect-error
ts.build.clause.case.switch({ labels: ['class'], statements: [] });
go.build.clause.case.switch({ labels: ['default'], statements: [] });
cs.build.clause.case.switch({ labels: ['default'], statements: [] });

// Python: a private name is no word.
py.build.expression.member({ object: 'a', property: 'class', $modifiers: ['privateName'] });
py.build.expression.call({ callee: 'print', arguments: [] });
// @ts-expect-error
py.build.expression.member({ object: 'a', property: 'class' });
// A modifier that may be missing allows no word.
declare const anyPrivate: readonly 'privateName'[];
declare const maybePrivate: readonly [] | readonly ['privateName'];
// @ts-expect-error
py.build.expression.member({ object: 'a', property: 'class', $modifiers: anyPrivate });
// @ts-expect-error
py.build.expression.member({ object: 'a', property: 'class', $modifiers: maybePrivate });
// @ts-expect-error
py.build.identifier('a', 'class');
// @ts-expect-error
py.build.identifier('class');
// @ts-expect-error
py.build.expression.call({ callee: 'f', arguments: ['class'] });

// Rust: the words that name a module stand where a name does.
rs.build.identifier('crate', 'a');
rs.build.identifier('super', 'super', 'a');
rs.build.expression.call({ callee: 'self', arguments: [] });
// @ts-expect-error
rs.build.identifier('fn', 'a');
// @ts-expect-error
rs.build.identifier('a', 'fn');
// @ts-expect-error
rs.build.expression.call({ callee: 'fn', arguments: [] });

go.build.identifier('a', 'B');
// @ts-expect-error
go.build.identifier('a', 'func');
// @ts-expect-error
go.build.identifier('func');
// @ts-expect-error
go.build.expression.call({ callee: 'func', arguments: [] });

cs.build.identifier('a', 'B');
// @ts-expect-error
cs.build.identifier('a', 'class');
// @ts-expect-error
cs.build.identifier('class');
