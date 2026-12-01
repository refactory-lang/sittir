import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import typescript from '../src/index.ts';

type Build = Record<string, (...args: unknown[]) => { $render(): string }>;

describe.each(['object', 'arena'] as const)('a kind takes its options in its own config, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it('builds a break statement whose config holds only its option, directly and nested', async () => {
		const ts = await engine;
		const build = ts.build as unknown as Build;
		const options = { terminator: ts.kinds.AutomaticSemicolon };
		const viaOptions = build['breakStatement']!({}, options).$render();
		expect(build['breakStatement']!({ ...options }).$render()).toBe(viaOptions);
		expect(build['breakStatement']!({ $type: ts.kinds.BreakStatement, ...options }).$render()).toBe(viaOptions);
		expect(build['statementBlock']!([{ $type: ts.kinds.BreakStatement, ...options }]).$render()).toBe(
			build['statementBlock']!([build['breakStatement']!({}, options)]).$render()
		);
	});

	it('reads a tagged config whose slot getter keeps its state in a private field', async () => {
		const ts = await engine;
		const build = ts.build as unknown as Build;
		class Hex {
			readonly $type = ts.kinds.NumberHex;
			readonly radixPrefix = '0X';
			readonly #value = 'ff';
			get content(): string {
				return this.#value;
			}
		}
		expect(build['arguments']!([new Hex()]).$render()).toBe('(0Xff)');
	});

	it('reads the options of a keyed config that follows a leading options object', async () => {
		const ts = await engine;
		const build = ts.build as unknown as Build;
		const options = { terminator: ts.kinds.AutomaticSemicolon };
		const statement = build['debuggerStatement']!({});
		const expected = build['statementBlock']!(options, { statements: [statement] }).$render();
		expect(build['statementBlock']!({}, { statements: [statement], ...options }).$render()).toBe(expected);
		expect(build['statementBlock']!({ statements: [statement], ...options }).$render()).toBe(expected);
		expect(() => build['statementBlock']!(options, { statements: [statement], ...options })).toThrow(/given twice/);
	});

	it('refuses an option given in the config and in the options parameter', async () => {
		const ts = await engine;
		const build = ts.build as unknown as Build;
		const options = { terminator: ts.kinds.AutomaticSemicolon };
		expect(() => build['breakStatement']!({ ...options }, options)).toThrow(/given twice/);
	});
});
