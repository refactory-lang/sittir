import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import rust from '../src/index.ts';

type Read = Readonly<Record<string, unknown>>;

const runtimes = {
	object: await portableRuntime(await sharedEngine(() => createEngine(rust, { api: 'strict', nodeStorage: 'object' }))),
	arena: await portableRuntime(await sharedEngine(() => createEngine(rust, { api: 'strict', nodeStorage: 'arena' })))
};
const extern = { $path: 'modifier.extern', abi: { $path: 'literal.string', elements: ['C'] } };
const fn = { $path: 'declaration.function', name: 'f', parameters: [], statements: [] };
const method = { $path: 'declaration.member.method.static', name: 'f', parameters: [], statements: [] };

const builds: readonly (readonly [string, Read, string])[] = [
	['a function, unsafe before async', { ...fn, $modifiers: ['unsafe', 'async'] }, 'async unsafe fn f() {}'],
	['a method, async before default', { ...method, $modifiers: ['async', 'default'] }, 'default async fn f() {}'],
	['a function, const before unsafe', { ...fn, $modifiers: ['const', 'unsafe'] }, 'const unsafe fn f() {}'],
	['a function, unsafe and extern', { ...fn, $modifiers: ['unsafe'], extern }, 'unsafe extern "C" fn f() {}'],
	['an fn pointer type, unsafe and extern', { $path: 'type.expression.function', $modifiers: ['unsafe'], extern, typeParameters: [], parameters: [] }, 'unsafe extern "C" fn()']
];

const flagsOf = (value: Read): readonly string[] => [...((value.$modifiers as readonly string[] | undefined) ?? [])].sort();

describe.each(Object.entries(runtimes))('function modifiers in %s storage', (_storage, runtime) => {
	const render = (node: unknown): string => String(runtime.engine.render(node as never));
	const statementOf = (source: string): Read => (runtime.read(runtime.engine.parse(source)) as { readonly statements: readonly Read[] }).statements[0]!;

	it.each(builds)('writes %s in rustc order', (_label, value, text) => {
		expect(render(runtime.build(value as never))).toBe(text);
	});

	it.each(builds.filter(([, value]) => value.$path === 'declaration.function'))('reads %s back from its render with the same flags', (_label, value) => {
		const read = statementOf(render(runtime.build(value as never)));
		expect(read).toMatchObject({ $path: value.$path });
		expect(flagsOf(read)).toEqual(flagsOf(value));
		expect(read.extern !== undefined).toBe(value.extern !== undefined);
	});

	it('rebuilds a default async method as the source wrote it', () => {
		const source = 'impl T for S {\n    default async fn f(&self) {}\n}';
		expect(render(runtime.build(statementOf(source) as never))).toBe(source);
	});
});
