import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import python from '../src/index.ts';

describe('a list-valued $with setter', () => {
	const source = 'x = 1\ny = 2\n';

	it('takes its items as arguments and keeps every one', async () => {
		const engine = await createEngine(python);
		const root = engine.parse(source);
		expect(String(engine.render(root.$with.statements(...root.statements())))).toBe(source);
	});

	it('takes one array in place of its items and keeps every one', async () => {
		const engine = await createEngine(python);
		const root = engine.parse(source);
		expect(String(engine.render(root.$with.statements([...root.statements()])))).toBe(source);
	});
});
