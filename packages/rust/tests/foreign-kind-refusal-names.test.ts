import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { updateDraft, withDraft } from '../../common/src/with-draft.ts';
import rust from '../src/index.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const places: readonly (readonly [title: string, put: (build: any, fn: any) => unknown])[] = [
	['an item of a list builder', (build, fn) => build.parametersElements(fn.body())],
	['a slot of a config', (build, fn) => build.functionItem({ name: 'g', parameters: fn.parameters(), body: fn.parameters() })],
	['a `$with` setter', (_, fn) => fn.$with.body(fn.parameters())],
	["a draft's slot", (_, fn) => withDraft(fn, (draft: any) => void (draft.body = fn.parameters()))],
	["an item of a draft's list", (_, fn) => withDraft(fn, (draft: any) => void draft.parameters.push(fn.body()))],
	["the slot of a draft a tree's update opened", (_, fn) => updateDraft(fn, (draft: any) => void (draft.body = fn.parameters()))],
	["a config of a draft's builder", (_, fn) => updateDraft(fn, (draft: any, build: any) => void (draft.body = build.block({ statements: [build.functionItem({ name: 'g', parameters: fn.parameters(), body: fn.parameters() })] })))]
];

describe.each(['arena', 'object'] as const)('a foreign-kind refusal under verifyStructure runtime, %s storage', (nodeStorage) => {
	it('names the refused kind and the kinds the slot admits', async () => {
		using engine = await createEngine(rust, { nodeStorage, verifyStructure: 'runtime' });
		const build = engine.build as unknown as Record<string, (...items: unknown[]) => unknown>;
		let message = '';
		try {
			build.parametersElements!(build.block!());
		} catch (error) {
			message = (error as Error).message;
		}
		expect(message).toMatch(/not a node of kind \d+ \(block\); the slot admits /);
		expect(/the slot admits (.*)$/.exec(message)![1]!.split(' / ')).toEqual(expect.arrayContaining(['parameter', 'variadic_parameter']));
	});

	it.each(places)('refuses a parsed node as it does a built one: %s', async (_, put) => {
		using engine = await createEngine(rust, { nodeStorage, verifyStructure: 'runtime' });
		const fn = engine.parse('fn f(a: u8) { x }\n').statements()[0];
		expect(() => put(engine.build, fn)).toThrow(/not a node of kind \d+ \((?:block|parameters_elements)\); the slot admits /);
	});

	it('takes a parsed node of a kind the slot admits', async () => {
		using engine = await createEngine(rust, { nodeStorage, verifyStructure: 'runtime' });
		const fn = engine.parse('fn f(a: u8) { x }\n').statements()[0] as any;
		expect(String(engine.build.functionItem({ name: 'g', parameters: fn.parameters(), body: fn.body() }))).toBe('fn g(a: u8) { x }');
	});
});
