import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import typescript from '../src/index.ts';

type Build = Record<string, (...args: unknown[]) => { $render(): string }>;

describe.each(['object', 'arena'] as const)('a direct loose factory reads $options, %s storage', (nodeStorage) => {
	const engine = createEngine(typescript, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it('takes the options of the block alone', async () => {
		const ts = await engine;
		const built = (ts.build as unknown as Build)['numberHex']!({ content: 'ff', $options: { radixPrefix: '0X' } });
		expect(built.$render()).toBe('0Xff');
	});

	it('takes the options of the parameter alone', async () => {
		const ts = await engine;
		const built = (ts.build as unknown as Build)['numberHex']!({ content: 'ff' }, { radixPrefix: '0X' });
		expect(built.$render()).toBe('0Xff');
	});

	it('refuses a key given in both the parameter and the block: a key given twice throws', async () => {
		const ts = await engine;
		expect(() =>
			(ts.build as unknown as Build)['numberHex']!({ content: 'ff', $options: { radixPrefix: '0X' } }, { radixPrefix: '0x' })
		).toThrow(/radixPrefix given twice/);
	});

	it('gives a class static block the terminator of its block', async () => {
		const ts = await engine;
		const block = (ts.build as unknown as Build)['classStaticBlock']!({
			body: ts.build.statementBlock(),
			$options: { terminator: ts.kinds.AutomaticSemicolon }
		}) as unknown as { terminator(): unknown };
		expect(block.terminator()).toBe(ts.kinds.AutomaticSemicolon);
	});
});
