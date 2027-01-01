import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import { recordOf } from '@semmetree/common/utils';
import typescript from '../src/index.ts';

type Structure = { readonly $path: string; readonly $modifiers?: readonly string[] } & Readonly<Record<string, unknown>>;

const DECLARATIONS = [
	['declare global { let x: number; }', 'declare global {\n  let x: number;\n}'],
	['declare global {}', 'declare global {}'],
	['declare let x: number;', 'declare let x: number;'],
	['declare type A = B;', 'declare type A = B;'],
	['declare enum E { A }', 'declare enum E {\n  A,\n}'],
	['declare namespace N {}', 'declare namespace N {}'],
	['declare function f(): void;', 'declare function f(): void;'],
	['declare class C {}', 'declare class C {}']
] as const;

describe.each(['object', 'arena'] as const)('an ambient declaration built from its structure in %s storage', async (nodeStorage) => {
	const engine = await sharedEngine(() => createEngine(typescript, { api: 'strict', nodeStorage }));
	const runtime = await portableOn(engine);
	const render = (node: unknown): string => String(runtime.engine.render(node as never));
	const read = (source: string): Structure => (runtime.read(runtime.engine.parse(source)) as { readonly statements: readonly Structure[] }).statements[0]!;
	const inThisStorage = (node: unknown): unknown => {
		expect(typeof recordOf(node)).toBe(nodeStorage === 'arena' ? 'number' : 'undefined');
		return node;
	};
	const build = (structure: Structure): unknown => inThisStorage(runtime.build(structure));

	it.each(DECLARATIONS)('builds %j, alone and in a block', (source, text) => {
		const structure = read(source);
		expect(structure.$modifiers).toContain('ambient');
		expect(render(build(structure))).toBe(text);
		const lines = text.split('\n').map((line) => `  ${line}`);
		expect(render(build({ $path: 'statement.block', statements: [structure] }))).toBe(['{', ...lines, '}'].join('\n'));
	});

	it('a global augmentation without its modifier stands in a declared module, and in no block', () => {
		const global = { $path: 'declaration.module.global', statements: [] };
		expect(render(build(global))).toBe('global {}');
		const module = read('declare module "m" { global {} }');
		expect(module).toMatchObject({ $path: 'declaration.module.external', statements: [global] });
		expect(render(build(module))).toBe('declare module "m" {\n  global {}\n}');
		expect(() => build({ $path: 'statement.block', statements: [global] })).toThrow(/declaration\.module\.global needs ambient in its \$modifiers/);
	});
});
