import { afterAll, describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import python from '../src/index.ts';

type Build = Record<string, (...args: unknown[]) => { $render(): string }>;

describe.each(['object', 'arena'] as const)('a kind takes its options in its own config, %s storage', (nodeStorage) => {
	const engine = createEngine(python, { nodeStorage });
	afterAll(async () => {
		(await engine).dispose();
	});

	it('takes a delimiter preference from the config of the kind that spells it', async () => {
		const py = await engine;
		const build = py.build as unknown as Build;
		expect(build['string']!({ contents: [], quote: "'" }).$render()).toBe(build['string']!({ contents: [] }, { quote: "'" }).$render());
		expect(build['string']!({ contents: [], quote: "'" }).$render()).toBe("''");
	});

	it('keeps an option the options parameter holds through a getter beside one in the config', async () => {
		const py = await engine;
		const build = py.build as unknown as Build;
		class Options {
			get marker(): string {
				return 'l';
			}
		}
		const kinds = py.kinds as unknown as Record<string, number>;
		expect(build['integerHexLong']!({ $type: kinds['IntegerHexLong'], content: 'ff', radixPrefix: '0X' }, new Options()).$render()).toBe('0Xffl');
	});
});
