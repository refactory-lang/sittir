import { expectTypeOf } from 'vitest';
import type { DraftBuilders, DraftNode, Engine, LeafLiteral, PortableSurface } from '@semmetree/types';
import type { GoAPI, Identifier as GoIdentifier, QualifiedType } from '../../packages/go/src/index.ts';
import type { JavaAPI } from '../../packages/java/src/index.ts';
import type { PythonAPI } from '../../packages/python/src/index.ts';
import type { QualifiedIdentifier as RustQualifiedIdentifier, RustAPI } from '../../packages/rust/src/index.ts';
import type { Identifier, QualifiedIdentifier, TypescriptAPI } from '../../packages/typescript/src/index.ts';

declare const parts: readonly [string, ...string[]];
declare const names: string[];

declare const ts: PortableSurface<TypescriptAPI>;
declare const rs: PortableSurface<RustAPI>;
declare const go: PortableSurface<GoAPI>;

const plain = ts.build.identifier('a');
const qualified = ts.build.identifier('A', 'B', 'C');
expectTypeOf(plain.$type).toEqualTypeOf<Identifier.Bound['$type']>();
expectTypeOf(plain.$text()).toEqualTypeOf<'a'>();
expectTypeOf(qualified.$type).toEqualTypeOf<QualifiedIdentifier.Bound['$type']>();
expectTypeOf(rs.build.identifier('crate', 'a').$type).toEqualTypeOf<RustQualifiedIdentifier.Bound['$type']>();
expectTypeOf(go.build.identifier('a', 'B').$type).toEqualTypeOf<QualifiedType.Bound['$type']>();
expectTypeOf(ts.build.identifier(...parts)).toEqualTypeOf<ReturnType<typeof ts.build.identifier.simple> | QualifiedIdentifier.Bound>();
ts.build.identifier(plain, 'b');
names.map((name) => ts.build.identifier(name));
// @ts-expect-error a list that may be empty names nothing
ts.build.identifier(...names);
// @ts-expect-error a name is needed
ts.build.identifier();
// @ts-expect-error only two names fit in go
go.build.identifier('a', 'b', 'c');
// @ts-expect-error a second name that isn't there is no name
go.build.identifier('a', undefined);
// @ts-expect-error a qualified name is no part of a name
ts.build.identifier(qualified, 'D');
// @ts-expect-error the index would be the second name
names.map(ts.build.identifier);

// Python's qualifier is a qualified name of one part, and takes a plain name for it as the other languages do.
declare const py: PortableSurface<PythonAPI>;
py.build.identifier.qualified({ qualifier: 'A', name: 'B' });
py.build.identifier.qualified({ qualifier: { $path: 'identifier.simple', $value: 'A' }, name: 'B' });
py.build.attribute({ path: { $path: 'identifier.qualified', qualifier: { $path: 'identifier.qualified', qualifier: 'a', name: 'b' }, name: 'c' } });

declare const t: Engine<TypescriptAPI>;
declare const g: Engine<GoAPI>;

const own = t.build.identifier('a');
expectTypeOf(own.$type).toEqualTypeOf<Identifier.Bound['$type']>();
expectTypeOf(t.build.identifier('A', 'B', 'C').$type).toEqualTypeOf<QualifiedIdentifier.Bound['$type']>();
expectTypeOf(t.build.identifier(...parts)).toEqualTypeOf<LeafLiteral<Identifier.Bound['$type'], string> | QualifiedIdentifier.Bound>();
t.build.identifier(own, 'b');
names.map((name) => t.build.identifier(name));
// @ts-expect-error a list that may be empty names nothing
t.build.identifier(...names);
// @ts-expect-error only two names fit in go
g.build.identifier('a', 'b', 'c');
// @ts-expect-error a second name that isn't there is no name
g.build.identifier('a', undefined);
declare const oneOrTwo: readonly [string] | readonly [string, string];
expectTypeOf(g.build.identifier(...oneOrTwo)).toEqualTypeOf<LeafLiteral<GoIdentifier.Bound['$type'], string> | QualifiedType.Bound>();
// @ts-expect-error the index would be the second name
names.map(t.build.identifier);

// A slot that holds another kind of name takes a name of plain parts and makes it that kind.
declare const j: Engine<JavaAPI>;
declare const jp: PortableSurface<JavaAPI>;
j.build.fieldDeclaration({ type: j.build.identifier('java', 'util', 'List'), declarators: ['x'] });
jp.build.declaration.parameter({ type: jp.build.identifier('java', 'util', 'List'), name: 'x' });
t.build.typeQuery(t.build.identifier('a', 'b'));
// @ts-expect-error an operand is no qualified name in typescript
t.build.binaryExpression({ left: t.build.identifier('a', 'b'), operator: '+', right: '1' });

// A callback's builders take the names too, and a draft node as one of them.
declare const edit: DraftBuilders<Engine<TypescriptAPI>['build']>;
declare const word: DraftNode<Identifier.Bound['$type']>;
expectTypeOf(edit.identifier('a')).toEqualTypeOf<typeof word>();
expectTypeOf(edit.identifier('A', 'B', 'C')).toEqualTypeOf<DraftNode<QualifiedIdentifier.Bound['$type']>>();
edit.identifier(word, 'b');
expectTypeOf(edit.identifier(...parts)).toEqualTypeOf<typeof word | DraftNode<QualifiedIdentifier.Bound['$type']>>();
// @ts-expect-error a list that may be empty names nothing
edit.identifier(...names);
declare const withNodes: readonly [string, ...(typeof word)[]];
edit.identifier(...withNodes);
declare const fromNode: readonly [typeof word, ...string[]];
// @ts-expect-error a name on its own is built from text
edit.identifier(...fromNode);
declare const goEdit: DraftBuilders<Engine<GoAPI>['build']>;
expectTypeOf(goEdit.identifier(...oneOrTwo)).toEqualTypeOf<DraftNode<GoIdentifier.Bound['$type']> | DraftNode<QualifiedType.Bound['$type']>>();
// @ts-expect-error only two names fit in go
goEdit.identifier('a', 'b', 'c');
// @ts-expect-error a second name that isn't there is no name
goEdit.identifier('a', undefined);
// @ts-expect-error the index would be the second name
names.map(edit.identifier);

// A reserved word is no name on its own, in java as in python.
// @ts-expect-error `class` is reserved in java
j.build.identifier('class');
declare const maybeReserved: 'ok' | 'class';
// @ts-expect-error one of the two is reserved
j.build.identifier(maybeReserved);
declare const javaEdit: DraftBuilders<Engine<JavaAPI>['build']>;
javaEdit.identifier('ok');
// @ts-expect-error `class` is reserved in an edit too
javaEdit.identifier('class');
// @ts-expect-error one of the two is reserved
javaEdit.identifier(maybeReserved);

// A slot that holds a path of plain names takes one, given as names or as one text.
declare const r: Engine<RustAPI>;
r.build.typeItem({ name: 'T', value: r.build.identifier('a', 'B') });
r.build.typeItem({ name: 'T', value: r.build.identifier('a', 'b', 'c', 'D') });
r.build.typeItem({ name: 'T', value: r.build.qualifiedIdentifier('a::b::C') });

// A reserved word is no name, in any place of the list. Each place refuses what the structure's slot refuses.
declare const pyOwn: Engine<PythonAPI>;
declare const reservedLast: readonly ['a', 'class'];
declare const reservedFirst: readonly ['class', 'a'];
declare const someText: string;
// @ts-expect-error a reserved word is no first name
j.build.identifier('class', 'Name');
// @ts-expect-error a reserved word is no last name
j.build.identifier('a', 'class');
// @ts-expect-error a reserved word is no name between two
j.build.identifier('a', 'class', 'B');
// @ts-expect-error one of the two texts is a reserved word
j.build.identifier('a', maybeReserved);
// @ts-expect-error a spread whose type names its texts is checked as the names are
j.build.identifier(...reservedLast);
// @ts-expect-error
j.build.identifier(...reservedFirst);
j.build.identifier(someText, 'B');
j.build.identifier('a', someText, 'C');
// @ts-expect-error a reserved word is no first name in an edit
javaEdit.identifier('class', 'Name');
// @ts-expect-error a reserved word is no last name in an edit
javaEdit.identifier('a', 'class');
// @ts-expect-error
javaEdit.identifier(...reservedLast);
javaEdit.identifier('a', someText);
// A list that may be one name alone is checked for that length as a name on its own.
declare const aloneOrTwo: readonly ['class'] | readonly ['a', 'b'];
declare const oneOrReserved: readonly ['a'] | readonly ['class', 'b'];
t.build.identifier(...aloneOrTwo);
edit.identifier(...aloneOrTwo);
// @ts-expect-error
t.build.identifier(...oneOrReserved);
// @ts-expect-error
edit.identifier(...oneOrReserved);
// @ts-expect-error
j.build.identifier(...aloneOrTwo);
// @ts-expect-error
javaEdit.identifier(...aloneOrTwo);
// The words a language takes as a part stay parts, and typescript's last name may be any word.
r.build.identifier('crate', 'a');
r.build.identifier('super', 'super', 'a');
t.build.identifier('a', 'class');
edit.identifier('a', 'class');
// @ts-expect-error
r.build.identifier('a', 'fn');
// @ts-expect-error
g.build.identifier('a', 'func');
// @ts-expect-error
pyOwn.build.identifier('a', 'def');
// @ts-expect-error
t.build.identifier('class', 'a');
