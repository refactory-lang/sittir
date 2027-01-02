import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import csharp from '@semmetree/csharp';
import go from '@semmetree/go';
import java from '@semmetree/java';
import python from '@semmetree/python';
import rust from '@semmetree/rust';
import typescript from '@semmetree/typescript';

describe.each(['object', 'arena'] as const)('a whole name as one text, in %s storage', async (nodeStorage) => {
	const ts = await sharedEngine(() => createEngine(typescript, { nodeStorage }));
	const jv = await sharedEngine(() => createEngine(java, { nodeStorage }));
	const cs = await sharedEngine(() => createEngine(csharp, { nodeStorage }));
	const py = await sharedEngine(() => createEngine(python, { nodeStorage }));
	const rs = await sharedEngine(() => createEngine(rust, { nodeStorage }));
	const g = await sharedEngine(() => createEngine(go, { nodeStorage }));

	const same = (built: { $render(): unknown; readonly $type: number }, nested: { $render(): unknown; readonly $type: number }, text: string): void => {
		expect(String(built.$render())).toBe(String(nested.$render()));
		expect(String(built.$render())).toBe(text);
		expect(built.$type).toBe(nested.$type);
	};

	it('builds what the nested config builds', () => {
		same(ts.build.qualifiedIdentifier('A.B.C'), ts.build.qualifiedIdentifier({ qualifier: { qualifier: 'A', name: 'B' }, name: 'C' }), 'A.B.C');
		same(ts.build.typeQueryMemberExpression('this.b.c'), ts.build.typeQueryMemberExpression({ object: ts.build.typeQueryMemberExpression({ object: ts.kinds.This, operator: '.', property: 'b' }), operator: '.', property: 'c' }), 'this.b.c');
		same(jv.build.scopedIdentifier('a.b.c'), jv.build.scopedIdentifier({ qualifier: { qualifier: 'a', name: 'b' }, name: 'c' }), 'a.b.c');
		same(jv.build.scopedTypeIdentifier('a.b.C'), jv.build.scopedTypeIdentifier({ qualifier: jv.build.scopedTypeIdentifier({ qualifier: 'a', name: 'b' }), name: 'C' }), 'a.b.C');
		same(cs.build.qualifiedName('A.B.C'), cs.build.qualifiedName({ qualifier: cs.build.qualifiedName({ qualifier: 'A', name: 'B' }), name: 'C' }), 'A.B.C');
		same(cs.build.aliasQualifiedName('global::B'), cs.build.aliasQualifiedName({ qualifier: 'global', name: 'B' }), 'global::B');
		same(py.build.dottedName('a.b.c'), py.build.dottedName({ qualifier: { qualifier: { name: 'a' }, name: 'b' }, name: 'c' }), 'a.b.c');
		same(py.build.dottedName('a'), py.build.dottedName({ name: 'a' }), 'a');
		same(rs.build.qualifiedIdentifier('a::b::C'), rs.build.qualifiedIdentifier({ qualifier: rs.build.qualifiedIdentifier({ qualifier: 'a', name: 'b' }), name: 'C' }), 'a::b::C');
		same(g.build.qualifiedType('a.B'), g.build.qualifiedType({ qualifier: 'a', name: 'B' }), 'a.B');
	});

	it('reads its left end as the same builder reads it', () => {
		const left = ts.build.qualifiedIdentifier('A.B.C').qualifier();
		expect(String((left as { $render(): unknown }).$render())).toBe('A.B');
		expect(left.$type).toBe(ts.kinds.QualifiedIdentifier);
		const alias = cs.build.qualifiedName('global::B.C').qualifier();
		expect(alias.$type).toBe(cs.kinds.AliasQualifiedName);
		const dotted = py.build.dottedName('a.b').qualifier();
		expect(dotted!.$type).toBe(py.kinds.DottedName);
	});

	it("holds rust's path words as the parser reads them, and a mark in front as nothing on the left", () => {
		expect(rs.build.qualifiedIdentifier('crate::a').qualifier()).toBe(rs.kinds.Crate);
		expect(rs.build.qualifiedIdentifier('self::a').qualifier()).toBe(rs.kinds.SelfModule);
		const supers = rs.build.qualifiedIdentifier('super::super::a');
		expect(String(supers.$render())).toBe('super::super::a');
		const root = rs.build.qualifiedIdentifier('::a');
		expect(String(root.$render())).toBe('::a');
		expect(root.qualifier()).toBeUndefined();
		expect(String(rs.build.qualifiedIdentifier('::a::b').$render())).toBe('::a::b');
	});

	it('refuses a text without the mark where the grammar needs one', () => {
		expect(() => rs.build.qualifiedIdentifier('a' as never)).toThrow(`QualifiedIdentifier: takes a name with '::' in it, not "a"`);
		expect(() => ts.build.qualifiedIdentifier('a' as never)).toThrow(`QualifiedIdentifier: takes a name with '.' in it, not "a"`);
		expect(() => g.build.qualifiedType('a' as never)).toThrow(`QualifiedType: takes a name with '.' in it, not "a"`);
	});

	it('refuses a part that is no plain name, and a third part where two fit', () => {
		expect(() => ts.build.qualifiedIdentifier('A<B>.C')).toThrow('"A<B>"');
		expect(() => ts.build.qualifiedIdentifier('A b.C')).toThrow('"A b"');
		for (const text of ['A..C', 'A.', '.A']) expect(() => ts.build.qualifiedIdentifier(text as never)).toThrow(/non-empty|not ""/);
		expect(() => py.build.dottedName('.a')).toThrow(/non-empty|not ""/);
		expect(() => rs.build.qualifiedIdentifier('a::' as never)).toThrow(/non-empty|not ""/);
		expect(() => g.build.qualifiedType('a.b.C' as never)).toThrow('a.b');
		expect(() => cs.build.aliasQualifiedName('a::b::C' as never)).toThrow('a::b');
		expect(() => cs.build.aliasQualifiedName('a.b::C')).toThrow('a.b');
	});

	it("is taken at a slot that sends every text to that builder, and at no other", () => {
		expect(String(py.build.importStatement('os.path').$render()).trim()).toBe('import os.path');
		expect(String(py.build.importStatement(['os.path', 'sys']).$render()).trim()).toBe('import os.path, sys');
		expect(() => py.build.importStatement('os path')).toThrow('os path');
		expect(() => ts.build.genericType({ type: 'A.B', typeArguments: ['C'] } as never)).toThrow('A.B');
		expect(String(ts.build.genericType({ type: ts.build.qualifiedIdentifier('A.B'), typeArguments: ['C'] }).$render())).toBe('A.B<C>');
	});
});
