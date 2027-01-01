import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import csharp from '@semmetree/csharp';
import go from '@semmetree/go';
import java from '@semmetree/java';
import python from '@semmetree/python';
import rust from '@semmetree/rust';
import typescript from '@semmetree/typescript';

const textOf = (built: { $render(): unknown }): string => String(built.$render());

describe.each(['object', 'arena'] as const)('build.identifier with several names, in %s storage', async (nodeStorage) => {
	const options = { api: 'portable', nodeStorage } as const;
	const ts = await sharedEngine(() => createEngine(typescript, options));
	const jv = await sharedEngine(() => createEngine(java, options));
	const cs = await sharedEngine(() => createEngine(csharp, options));
	const py = await sharedEngine(() => createEngine(python, options));
	const rs = await sharedEngine(() => createEngine(rust, options));
	const g = await sharedEngine(() => createEngine(go, options));

	it('builds the qualified name, each language writing its own mark', () => {
		for (const built of [ts.build.identifier('A', 'B'), jv.build.identifier('A', 'B'), cs.build.identifier('A', 'B'), py.build.identifier('A', 'B')]) expect(textOf(built)).toBe('A.B');
		for (const built of [ts.build.identifier('A', 'B', 'C', 'D'), jv.build.identifier('A', 'B', 'C', 'D'), cs.build.identifier('A', 'B', 'C', 'D'), py.build.identifier('A', 'B', 'C', 'D')]) expect(textOf(built)).toBe('A.B.C.D');
		expect(textOf(rs.build.identifier('A', 'B', 'C'))).toBe('A::B::C');
		expect(textOf(rs.build.identifier('crate', 'a'))).toBe('crate::a');
		expect(textOf(rs.build.identifier('super', 'super', 'a'))).toBe('super::super::a');
		expect(textOf(g.build.identifier('a', 'B'))).toBe('a.B');
	});

	it('builds what the builder of the qualified name builds, which every language has', () => {
		expect(ts.build.identifier('A', 'B').$type).toBe(ts.build.identifier.qualified({ qualifier: 'A', name: 'B' }).$type);
		expect(jv.build.identifier('A', 'B').$type).toBe(jv.build.identifier.qualified({ qualifier: 'A', name: 'B' }).$type);
		expect(rs.build.identifier('A', 'B').$type).toBe(rs.build.identifier.qualified({ qualifier: 'A', name: 'B' }).$type);
		const leaf = py.build.identifier('A') as never;
		for (const qualifier of ['A', leaf, { $path: 'identifier.simple', $value: 'A' }, { $path: 'identifier.qualified', name: 'A' }, py.build.identifier.qualified({ name: 'A' })] as const) {
			const dotted = py.build.identifier.qualified({ qualifier, name: 'B' });
			expect(textOf(dotted)).toBe('A.B');
			expect(dotted.$type).toBe(py.build.identifier('A', 'B').$type);
			expect(dotted.qualifier()?.$type).toBe(dotted.$type);
		}
		expect(() => py.build.identifier.qualified({ qualifier: 'class' as string, name: 'B' })).toThrow("'class' is a reserved word");
	});

	it('builds the plain name from one, as text and as node', () => {
		type Names = { identifier(...names: unknown[]): { $render(): unknown } };
		const listed = (...engines: readonly { readonly build: unknown }[]) => engines;
		for (const engine of listed(ts, jv, cs, py, rs, g)) {
			const build = engine.build as Names;
			expect(textOf(build.identifier('a'))).toBe('a');
			expect(textOf(build.identifier(build.identifier('a'), 'b'))).toMatch(/^a(\.|::)b$/);
			expect(textOf(build.identifier('a', build.identifier('b')))).toMatch(/^a(\.|::)b$/);
		}
	});

	it('takes a spread of names that holds at least one', () => {
		const parts: readonly [string, ...string[]] = ['A', 'B', 'C'];
		expect(textOf(ts.build.identifier(...parts))).toBe('A.B.C');
	});

	it('refuses an argument that is no plain name by its position, and a third name where two fit', () => {
		const refuses = (call: () => unknown, message: string): void => expect(call).toThrow(message);
		const loose = ts.build.identifier as (...names: unknown[]) => unknown;
		refuses(() => loose('a', 0), 'identifier: name 2 takes a text or a plain name, not 0');
		refuses(() => loose('a', undefined), 'identifier: name 2 takes a text or a plain name, not undefined');
		refuses(() => loose('a', 'b', { $path: 'identifier.simple', $value: 'c' }), 'identifier: name 3 takes a text or a plain name');
		refuses(() => loose(ts.build.identifier('a', 'b'), 'c'), 'identifier: name 1 takes a text or a plain name');
		refuses(() => ['a', 'b'].map(loose), 'identifier: name 2 takes a text or a plain name, not 0');
		refuses(() => (g.build.identifier as typeof loose)('a', 'b', 'c'), 'identifier: takes 2 names at most, not 3');
		refuses(() => loose(), 'identifier');
	});

	it('reads no mark from a text', () => {
		expect(() => ts.build.identifier('A.B', 'C')).toThrow('A.B');
		expect(() => rs.build.identifier('A::B', 'C')).toThrow('A::B');
	});
});

describe.each(['object', 'arena'] as const)('t.identifier with several names, in %s storage', async (nodeStorage) => {
	const ts = await sharedEngine(() => createEngine(typescript, { nodeStorage }));
	const jv = await sharedEngine(() => createEngine(java, { nodeStorage }));
	const cs = await sharedEngine(() => createEngine(csharp, { nodeStorage }));
	const py = await sharedEngine(() => createEngine(python, { nodeStorage }));
	const rs = await sharedEngine(() => createEngine(rust, { nodeStorage }));
	const g = await sharedEngine(() => createEngine(go, { nodeStorage }));

	it("builds the qualified name, and the grammar's plain name from one", () => {
		for (const built of [ts.build.identifier('A', 'B', 'C'), jv.build.identifier('A', 'B', 'C'), cs.build.identifier('A', 'B', 'C'), py.build.identifier('A', 'B', 'C')]) expect(textOf(built)).toBe('A.B.C');
		expect(textOf(rs.build.identifier('crate', 'a', 'b'))).toBe('crate::a::b');
		expect(textOf(g.build.identifier('a', 'B'))).toBe('a.B');
		expect(ts.build.identifier('A', 'B').$type).toBe(ts.kinds.QualifiedIdentifier);
		expect(ts.build.identifier('a').$type).toBe(ts.kinds.Identifier);
		expect(textOf(ts.build.identifier(ts.build.identifier('a'), 'b'))).toBe('a.b');
	});

	it('refuses an argument that is no plain name by its position, and a third name where two fit', () => {
		const loose = ts.build.identifier as unknown as (...names: unknown[]) => unknown;
		expect(() => loose('a', undefined)).toThrow('Identifier: name 2 takes a text or a plain name, not undefined');
		expect(() => ['a', 'b'].map(loose)).toThrow('Identifier: name 2 takes a text or a plain name, not 0');
		expect(() => (g.build.identifier as unknown as typeof loose)('a', 'b', 'c')).toThrow('Identifier: takes 2 names at most, not 3');
	});
});

describe.each([
	{ nodeStorage: 'object', verifyStructure: undefined },
	{ nodeStorage: 'arena', verifyStructure: undefined },
	{ nodeStorage: 'object', verifyStructure: 'runtime' },
	{ nodeStorage: 'arena', verifyStructure: 'runtime' }
] as const)('a name of plain parts at a slot that holds another kind of name, $nodeStorage, checks: $verifyStructure', async (options) => {
	const ts = await sharedEngine(() => createEngine(typescript, options));
	const jv = await sharedEngine(() => createEngine(java, options));
	const py = await sharedEngine(() => createEngine(python, options));
	const rs = await sharedEngine(() => createEngine(rust, options));
	const portable = { ...options, api: 'portable' } as const;
	const tsp = await sharedEngine(() => createEngine(typescript, portable));
	const jvp = await sharedEngine(() => createEngine(java, portable));
	const pyp = await sharedEngine(() => createEngine(python, portable));
	const rsp = await sharedEngine(() => createEngine(rust, portable));

	it('becomes that kind in the direct API, its left end too', () => {
		const field = jv.build.fieldDeclaration({ type: jv.build.identifier('java', 'util', 'List'), declarators: ['x'] });
		expect(textOf(field)).toBe('java.util.List x;');
		const type = field.type() as unknown as { readonly $type: number; qualifier(): { readonly $type: number } };
		expect(type.$type).toBe(jv.kinds.ScopedTypeIdentifier);
		expect(type.qualifier().$type).toBe(jv.kinds.ScopedTypeIdentifier);
		const query = ts.build.typeQuery(ts.build.identifier('a', 'b', 'c'));
		expect(textOf(query)).toBe('typeof a.b.c');
		expect((query.expression() as { readonly $type: number }).$type).toBe(ts.kinds.TypeQueryMemberExpression);
	});

	it('becomes that kind in a setter, and inside what the slot puts around it', () => {
		const field = jv.build.fieldDeclaration({ type: 'A', declarators: ['x'] });
		expect(textOf(field.$with.type(jv.build.identifier('java', 'util', 'List')))).toBe('java.util.List x;');
		expect(textOf(jv.build.classDeclaration({ name: 'A', extends: jv.build.identifier('b', 'C'), body: [] }))).toMatch(/^class A extends b\.C/);
		const query = ts.build.typeQuery(ts.build.identifier('a'));
		expect(textOf(query.$with.expression(ts.build.identifier('b', 'c')))).toBe('typeof b.c');
	});

	it('becomes that kind in the portable API', () => {
		const parameter = jvp.build.declaration.parameter({ type: jvp.build.identifier('java', 'util', 'List'), name: 'x' });
		expect(textOf(parameter)).toBe('java.util.List x');
		expect(textOf(tsp.build.type.expression.unary.typeof({ expression: tsp.build.identifier('a', 'b', 'c') }))).toBe('typeof a.b.c');
		const inner = [{ $path: 'identifier.qualified', qualifier: 'a', name: 'b' }, { $path: 'identifier.qualified', qualifier: pyp.build.identifier('a') as never, name: 'b' }, pyp.build.identifier('a', 'b')] as const;
		for (const qualifier of inner) {
			const path = { $path: 'identifier.qualified', qualifier, name: 'c' } as const;
			expect(textOf(pyp.build.attribute({ path }))).toBe('@a.b.c\n');
			expect(textOf(pyp.build.attribute({ path: pyp.build.identifier.qualified({ qualifier, name: 'c' }) as never }))).toBe('@a.b.c\n');
			expect(textOf(pyp.build.attribute({ path: { $path: 'identifier.qualified', qualifier: path, name: 'd' } }))).toBe('@a.b.c.d\n');
		}
		expect(textOf(rsp.build.declaration.variable({ name: 'x', type: rsp.build.identifier('super', 'a', 'B') as never, value: 'y' }))).toBe('let x: super::a::B = y;');
	});

	it('is refused in the portable API where that kind has no place for one of its parts', () => {
		const inType = (type: ReturnType<typeof rsp.build.identifier.qualified>) => rsp.build.declaration.variable({ name: 'x', type: type as never, value: 'y' });
		expect(() => inType(rsp.build.identifier('a', 'super'))).toThrow('identifier.qualified.name has no seat for kind');
		expect(textOf(rsp.build.identifier('a', 'super'))).toBe('a::super');
	});

	it('stays what it is where the slot holds it, in the languages whose kinds share a builder too', () => {
		expect(textOf(jv.build.packageDeclaration({ name: jv.build.identifier('java', 'util') }))).toBe('package java.util;');
		expect(textOf(py.build.importStatement(py.build.identifier('os', 'path'))).trim()).toBe('import os.path');
		expect(textOf(rs.build.typeItem({ name: 'T', value: rs.build.identifier('a', 'B') }))).toBe('type T = a::B;');
	});

	it('keeps the comments of the name and of its parts', () => {
		const comment = (text: string) => jv.build.blockComment(text);
		const held = (type: ReturnType<typeof jv.build.scopedIdentifier>) => textOf(jv.build.fieldDeclaration({ type, declarators: ['x'] }));
		const name = jv.build.identifier('a', 'B');
		expect(held(name.$trivia.with({ leading: [comment(' c ')] }))).toMatch(/^\/\* c \*\/\s*a\.B x;$/);
		expect(held(name.$trivia.with({ trailing: [comment(' c ')] }))).toMatch(/^a\.B\s*\/\* c \*\/\s*x;$/);
		const part = jv.build.scopedIdentifier({ qualifier: 'a', name: 'b' }).$trivia.with({ trailing: [comment(' p ')] });
		expect(held(jv.build.scopedIdentifier({ qualifier: part, name: 'C' }))).toMatch(/^a\.b\s*\/\* p \*\/\s*\.C x;$/);
	});

	it('is built by the builders of an edit, from a draft node too', () => {
		const declared = jv.build.packageDeclaration({ name: 'a' });
		declared.$update((draft, build) => {
			draft.name = build.identifier(build.identifier('b'), 'c', 'd');
		});
		expect(textOf(declared)).toBe('package b.c.d;');
		const field = jv.build.fieldDeclaration({ type: 'A', declarators: ['x'] });
		field.$update((draft, build) => {
			draft.type = build.identifier('java', 'util', 'List');
		});
		expect(textOf(field)).toBe('java.util.List x;');
	});

	it('keeps its comments in an edit: assigned, and given to a builder of the callback', () => {
		const commented = () => jv.build.identifier('a', 'b', 'C').$trivia.with({ leading: [jv.build.blockComment(' c ')] });
		const field = jv.build.fieldDeclaration({ type: 'A', declarators: ['x'] });
		const expected = /^\/\* c \*\/\s*a\.b\.C x;$/;
		expect(textOf(field.$withEdits((draft) => void (draft.type = commented())))).toMatch(expected);
		expect(textOf(jv.build.classDeclaration({ name: 'A', body: [field] }).$withEdits((draft, build) => void (draft.body = [build.fieldDeclaration({ type: commented(), declarators: ['x'] })])))).toMatch(/\/\* c \*\/\s*a\.b\.C x;/);
		const query = ts.build.typeQuery(ts.build.identifier('a'));
		const name = ts.build.identifier('b', 'c').$trivia.with({ leading: [ts.build.comment.block(' c ')] });
		expect(textOf(query.$withEdits((draft) => void (draft.expression = name)))).toMatch(/^typeof \/\* c \*\/\s*b\.c$/);
	});

	it('is taken from another place of the draft, with its comments', () => {
		const annotation = jv.build.markerAnnotation({ path: jv.build.identifier('a', 'B').$trivia.with({ leading: [jv.build.blockComment(' c ')] }) });
		const field = jv.build.fieldDeclaration({ modifiers: [annotation], type: 'A', declarators: ['x'] });
		const edited = field.$withEdits((draft) => {
			const [first] = draft.modifiers!.elements;
			draft.type = (first as unknown as { readonly path: typeof draft.type }).path;
		});
		expect(textOf(edited)).toMatch(/^@\/\* c \*\/\s*a\.B\s+\/\* c \*\/\s*a\.B x;$/);
	});

	it('is refused where a slot takes no name', () => {
		expect(() => textOf(ts.build.binaryExpression({ left: ts.build.identifier('a', 'b') as never, operator: '+', right: '1' }))).toThrow();
	});
});
