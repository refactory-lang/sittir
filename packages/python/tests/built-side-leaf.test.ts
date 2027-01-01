import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import python from '../src/index.ts';

describe.each(['object', 'arena'] as const)('a built leaf written to a side, in %s storage', (nodeStorage) => {
	it('reads back as a built leaf of its kind that renders its bytes', async () => {
		const py = await createEngine(python, { nodeStorage });
		const continuation = py.build.lineContinuation.newline('\\\n');
		const call = py.build.call({ callee: 'f', arguments: py.build.argumentList() }).$trivia.with({ trailing: [continuation] });
		const [item] = call.$trivia.trailing();
		const node = item as unknown as { $type: number; $text(): string; $render(): unknown };
		expect(node.$type).toBe((continuation as unknown as { $type: number }).$type);
		expect(node.$text()).toBe('\\\n');
		expect(String(node.$render())).toBe('\\\n');
		expect(py.isNode(item)).toBe(true);
	});
});
