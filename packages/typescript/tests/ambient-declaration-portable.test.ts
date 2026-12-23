import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime, scopeBuilders } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import { recordOf } from '@sittir/common/utils';
import typescript from '../src/index.ts';
import { portableBuild } from '../src/portable/build.ts';

type Structure = { readonly $path: string; readonly $modifiers?: readonly string[] } & Readonly<Record<string, unknown>>;

const DECLARATIONS = [
	['declare global { let x: number; }', 'declare global {\n  let x: number;\n}'],
	['declare global {}', 'declare global {}'],
	['declare let x: number;', 'declare let x: number;'],
	['declare type A = B;', 'declare type A = B;'],
	['declare enum E { A }', 'declare enum E {\n  A,\n}'],
	['declare namespace N {}', 'declare namespace N {}']
] as const;

const NOT_GENERATED = [
	['declare function f(): void;', 'declare function f(): void;'],
	['declare class C {}', 'declare class C {}']
] as const;

describe.each(['object', 'arena'] as const)('an ambient declaration built from its structure in %s storage', async (nodeStorage) => {
	const engine = await sharedEngine(() => createEngine(typescript, { api: 'strict', nodeStorage }));
	const runtime = await portableRuntime(engine);
	const render = (node: unknown): string => String(runtime.engine.render(node as never));
	const read = (source: string): Structure => (runtime.read(runtime.engine.parse(source)) as { readonly statements: readonly Structure[] }).statements[0]!;
	const inThisStorage = (node: unknown): unknown => {
		expect(typeof recordOf(node)).toBe(nodeStorage === 'arena' ? 'number' : 'undefined');
		return node;
	};
	const interpreted = (structure: Structure): unknown => inThisStorage(runtime.build(structure as never));
	const scoped: unknown = scopeBuilders(engine, portableBuild);
	const generated = (structure: Structure): unknown => {
		const build = structure.$path.split('.').reduce<unknown>((at, key) => (at as Readonly<Record<string, unknown>> | undefined)?.[key], scoped);
		if (typeof build !== 'function') throw new Error(`${structure.$path} is not generated`);
		return inThisStorage((build as (input: Structure) => unknown)(structure));
	};

	const buildsAloneAndInABlock = (build: (structure: Structure) => unknown, source: string, text: string): void => {
		const structure = read(source);
		expect(structure.$modifiers).toContain('ambient');
		expect(render(build(structure))).toBe(text);
		const lines = text.split('\n').map((line) => `  ${line}`);
		expect(render(build({ $path: 'statement.block', statements: [structure] }))).toBe(['{', ...lines, '}'].join('\n'));
	};

	it.each([...DECLARATIONS, ...NOT_GENERATED])('the interpreter builds %j, alone and in a block', (source, text) => buildsAloneAndInABlock(interpreted, source, text));

	it.each(DECLARATIONS)('the generated build builds %j, alone and in a block', (source, text) => buildsAloneAndInABlock(generated, source, text));

	it('a global augmentation is refused without its modifier, which only a declare writes', () => {
		const global = { $path: 'declaration.module.global', statements: [] };
		for (const build of [interpreted, generated])
			for (const structure of [global, { $path: 'statement.block', statements: [global] }]) expect(() => build(structure)).toThrow(/declaration\.module\.global needs ambient in its \$modifiers/);
	});

	it.fails.each(NOT_GENERATED)('the generated build should build %j, whose own path it leaves out', (source, text) => buildsAloneAndInABlock(generated, source, text));
});
