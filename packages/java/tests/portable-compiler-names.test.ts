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

const withoutSpace = (text: string): string => text.replace(/\s+/g, '');

const inMethod = (statement: string): string => `class A { Object f() { ${statement} } }\n`;

const rows: ReadonlyArray<readonly [row: string, source: string, path: string, read: Record<string, unknown>, gone: readonly string[]]> = [
	['D1', inMethod('m(x);'), 'expression.call', { callee: 'm', arguments: ['x'] }, ['function']],
	['D1', inMethod('o.m(x);'), 'expression.call.member', { callee: { $path: 'expression.member', object: 'o', property: 'm' } }, ['function']],
	['D6', inMethod('return Foo::bar;'), 'expression.member_reference', { object: 'Foo', method: 'bar' }, ['name']],
	['D6', inMethod('return ArrayList::new;'), 'expression.member_reference', { object: 'ArrayList', method: 'new' }, ['name']],
	['D7', inMethod('java.util.List<String> x = null;'), 'type.expression.instantiation', { type: { $path: 'identifier.qualified' } }, ['name']]
];

describe.each(Object.entries(engines))('java reads take the compiler names, and build back, in %s storage', (_, engine) => {
	const runtime = portableRuntime(engine);

	it.each(rows)('%s: %j reads %s', async (_row, source, path, read, gone) => {
		const parsed = engine.parse(source) as { $errors: readonly unknown[] };
		expect(parsed.$errors).toHaveLength(0);
		const { read: readOf, build } = await runtime;
		const [found] = readsAt(readOf(parsed as never), path);
		expect(found, path).toBeDefined();
		expect(found).toMatchObject(read);
		for (const member of gone) expect(found).not.toHaveProperty(member);
		expect(withoutSpace(String(engine.render(build(readOf(engine.parse(source) as never) as never) as never)))).toBe(withoutSpace(source));
	});
});
