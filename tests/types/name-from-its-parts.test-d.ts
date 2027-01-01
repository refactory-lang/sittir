import { expectTypeOf } from 'vitest';
import type { DraftBuilders, DraftNode, Engine, LeafLiteral, PortableSurface } from '@semmetree/types';
import type { GoAPI, QualifiedType } from '../../packages/go/src/index.ts';
import type { JavaAPI } from '../../packages/java/src/index.ts';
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
expectTypeOf(qualified.$type).toEqualTypeOf<QualifiedIdentifier.Bound['$type']>();
expectTypeOf(rs.build.identifier('crate', 'a').$type).toEqualTypeOf<RustQualifiedIdentifier.Bound['$type']>();
expectTypeOf(go.build.identifier('a', 'B').$type).toEqualTypeOf<QualifiedType.Bound['$type']>();
expectTypeOf(ts.build.identifier(...parts)).toEqualTypeOf<typeof plain | typeof qualified>();
ts.build.identifier(plain, 'b');
names.map((name) => ts.build.identifier(name));
// @ts-expect-error a list that may be empty names nothing
ts.build.identifier(...names);
// @ts-expect-error a name is needed
ts.build.identifier();
// @ts-expect-error only two names fit in go
go.build.identifier('a', 'b', 'c');
// @ts-expect-error a qualified name is no part of a name
ts.build.identifier(qualified, 'D');
// @ts-expect-error the index would be the second name
names.map(ts.build.identifier);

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
// @ts-expect-error the index would be the second name
names.map(edit.identifier);

// A reserved word is no name on its own, in java as in python.
// @ts-expect-error `class` is reserved in java
j.build.identifier('class');

// A slot that holds a path of plain names takes one, given as names or as one text.
declare const r: Engine<RustAPI>;
r.build.typeItem({ name: 'T', value: r.build.identifier('a', 'B') });
r.build.typeItem({ name: 'T', value: r.build.identifier('a', 'b', 'c', 'D') });
r.build.typeItem({ name: 'T', value: r.build.qualifiedIdentifier('a::b::C') });
