import { expectTypeOf } from 'vitest';
import type { Engine } from '@semmetree/types';
import type { CsharpAPI } from '../../packages/csharp/src/index.ts';
import type { GoAPI } from '../../packages/go/src/index.ts';
import type { DottedName, PythonAPI } from '../../packages/python/src/index.ts';
import type { QualifiedIdentifier, RustAPI } from '../../packages/rust/src/index.ts';
import type { TypescriptAPI } from '../../packages/typescript/src/index.ts';

declare const ts: Engine<TypescriptAPI>;
declare const rs: Engine<RustAPI>;
declare const py: Engine<PythonAPI>;
declare const go: Engine<GoAPI>;
declare const cs: Engine<CsharpAPI>;
declare const text: string;

ts.build.qualifiedIdentifier('A.B.C');
ts.build.qualifiedIdentifier(text);
ts.build.typeQueryMemberExpression('a.b');
// @ts-expect-error one name is no qualified name
ts.build.qualifiedIdentifier('A');
// @ts-expect-error one name is no qualified name
ts.build.typeQueryMemberExpression('a');

rs.build.qualifiedIdentifier('::a');
rs.build.qualifiedIdentifier('a::b::C');
// @ts-expect-error the path would start at the root, which the text doesn't say
rs.build.qualifiedIdentifier('a');

go.build.qualifiedType('a.B');
go.build.qualifiedType(text);
// @ts-expect-error a third name where two fit
go.build.qualifiedType('a.b.C');
// @ts-expect-error one name is no qualified type
go.build.qualifiedType('B');

cs.build.qualifiedName('global::A.B.C');
cs.build.aliasQualifiedName('global::B');
// @ts-expect-error a third name where two fit
cs.build.aliasQualifiedName('a::b::C');

py.build.importStatement('os.path');
// @ts-expect-error its left end has type arguments, so no text of plain names builds it
py.build.memberType('a.b');

// A node built from a text whose parts the types don't read is any node of its kind; one plain name reads as before.
expectTypeOf(py.build.dottedName(text)).toEqualTypeOf<DottedName.Bound>();
expectTypeOf(py.build.dottedName('a').qualifier()).toEqualTypeOf<undefined>();
expectTypeOf(py.build.dottedName('a.b').qualifier().qualifier()).toEqualTypeOf<undefined>();
expectTypeOf(rs.build.qualifiedIdentifier(text)).toEqualTypeOf<QualifiedIdentifier.Bound>();
expectTypeOf(rs.build.qualifiedIdentifier('::a::b')).toEqualTypeOf<QualifiedIdentifier.Bound>();

// A literal text may have many parts.
py.build.dottedName('a.b.c.d.e.f.g.h.i.j.k.l.m.n.o.p.q.r.s.t.a.b.c.d.e.f.g.h.i.j.k.l.m.n.o.p.q.r.s.t.a.b.c.d.e.f.g.h.i.j');
rs.build.qualifiedIdentifier('a::b::c::d::e::f::g::h::i::j::k::l::m::n::o::p::q::r::s::t::a::b::c::d::e::f::g::h::i::j::k::l::m::n::o::p::q::r::s::t::a::b::c');

// The parts of a literal text are read where each end is a name.
expectTypeOf(rs.build.qualifiedIdentifier('a::b::c').qualifier().$type).toEqualTypeOf<QualifiedIdentifier.Bound['$type']>();
