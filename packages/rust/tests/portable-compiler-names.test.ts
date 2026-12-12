import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import language from '../src/index.ts';

type Read = { readonly $path?: string; readonly [slot: string]: unknown };

const engines = {
	arena: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { api: 'strict', nodeStorage: 'object' }))
};

const readsAt = (value: unknown, path: string, found: Read[] = []): Read[] => {
	if (Array.isArray(value)) for (const item of value) readsAt(item, path, found);
	else if (value !== null && typeof value === 'object' && !('$type' in value)) {
		if ((value as Read).$path === path) found.push(value as Read);
		for (const member of Object.values(value)) readsAt(member, path, found);
	}
	return found;
};

const rows: ReadonlyArray<readonly [row: string, source: string, path: string, read: Record<string, unknown>, gone: readonly string[]]> = [
	['N1', 'type A = <T as Iterator>::Item;\n', 'type.qualified', { type: 'T', trait: 'Iterator' }, ['alias']],
	['N10', "type F = for<'a> fn(&'a u8);\n", 'type.function', { typeParameters: [{ $path: 'identifier.lifetime', name: 'a' }] }, ['forLifetimes']],
	['N14', 'use a::{b, c};\n', 'clause.import.list', { items: ['b', 'c'] }, ['useClauses']],
	['N15', 'union U {\n    a: u8,\n}\n', 'declaration.type.union', { fields: [{ $path: 'declaration.member.field', name: 'a', type: 'u8' }] }, ['body']],
	['U2', 'type A = Vec<u8>;\n', 'type.generic', { name: 'Vec' }, ['type']],
	['U3', 'type A = (u8, i32);\n', 'type.tuple', { elements: ['u8', 'i32'] }, ['types']],
	['C11', 'fn g() {\n    <T>::f();\n}\n', 'identifier.qualified', { qualifier: { $path: 'type.qualified', type: 'T' } }, []],
	['C11', 'fn g() {\n    <T as Tr>::f();\n}\n', 'identifier.qualified', { qualifier: { $path: 'type.qualified', type: 'T', trait: 'Tr' } }, []],
	['C17', 'impl !Send for X {}\n', 'declaration.extension', { type: 'X', implements: 'Send', $modifiers: ['negative'] }, ['trait', 'traitClause', '$flags']],
	['C17', 'impl Send for X {}\n', 'declaration.extension', { type: 'X', implements: 'Send' }, ['trait', '$modifiers']],
	['X1', 'type T = m!();\n', 'type.macro', { function: 'm', arguments: { $path: 'element.macro.token_tree.delimited.paren' } }, []],
	['X2', 'fn f() {\n    let m!() = x;\n}\n', 'pattern.macro', { function: 'm', arguments: { $path: 'element.macro.token_tree.delimited.paren' } }, []],
	['X3', 'fn f() {\n    match x {\n        const {\n            N\n        } => {}\n    }\n}\n', 'pattern.const', { trailingExpression: 'N' }, []],
	['Y1', 'fn f() {\n    match x {\n        Some(m!()) | 1 => {}\n    }\n}\n', 'pattern.expression.call.construct', { type: 'Some', arguments: [{ $path: 'pattern.macro', function: 'm' }] }, []],
	['Y14', 'fn f() {\n    match x {\n        A | B | C => {}\n    }\n}\n', 'pattern.or', { patterns: ['A', 'B', 'C'] }, ['left', 'right']]
];

const normalized: ReadonlyArray<readonly [row: string, source: string, path: string, read: Record<string, unknown>, built: string]> = [
	['Y2', 'fn f() {\n    let (| x | x, 1) = t;\n}\n', 'pattern.tuple', { elements: [{ $path: 'pattern.or', patterns: ['x', 'x'] }, { $path: 'literal.number.integer', $value: 1 }] }, 'fn f() {\n    let (x | x, 1) = t;\n}\n'],
	['Y14', 'fn f() {\n    match x {\n        | A | B => {}\n    }\n}\n', 'pattern.or', { patterns: ['A', 'B'] }, 'fn f() {\n    match x {\n        A | B => {}\n    }\n}\n'],
	['Y14', 'fn f() {\n    match x {\n        | A => {}\n    }\n}\n', 'clause.case.match', { pattern: 'A' }, 'fn f() {\n    match x {\n        A => {}\n    }\n}\n']
];

describe.each(Object.entries(engines))('rust reads take the compiler names, and build back, in %s storage', (_, engine) => {
	const runtime = portableRuntime(engine);

	it.each(rows)('%s: %j reads %s', async (_row, source, path, read, gone) => {
		const parsed = engine.parse(source) as { $errors: readonly unknown[] };
		expect(parsed.$errors).toHaveLength(0);
		const { read: readOf, build } = await runtime;
		const [found] = readsAt(readOf(parsed as never), path);
		expect(found, path).toBeDefined();
		expect(found).toMatchObject(read);
		for (const member of gone) expect(found).not.toHaveProperty(member);
		expect(String(engine.render(build(readOf(engine.parse(source) as never) as never) as never))).toBe(source);
	});

	it('Y14: a built or-pattern writes its cases without a leading bar', async () => {
		const { build } = await runtime;
		expect(String(engine.render(build({ $path: 'pattern.or', patterns: ['A', 'B'] } as never) as never))).toBe('A | B');
	});

	it.each(normalized)('%s: %j reads %s, and builds the preferred form', async (_row, source, path, read, built) => {
		const parsed = engine.parse(source) as { $errors: readonly unknown[] };
		expect(parsed.$errors).toHaveLength(0);
		const { read: readOf, build } = await runtime;
		const [found] = readsAt(readOf(parsed as never), path);
		expect(found, path).toBeDefined();
		expect(found).toMatchObject(read);
		expect(String(engine.render(build(readOf(engine.parse(source) as never) as never) as never))).toBe(built);
	});

});
