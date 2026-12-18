import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import test from 'node:test';
import python from '../../../../../packages/python/dist/index.js';
import typescript from '../../../../../packages/typescript/dist/index.js';
import { editable } from './draft.mjs';

for (const [language, source] of [
	[python, 'def foo(x):\n    return x\n'],
	[typescript, 'function foo(x: number) { return x; }']
]) {
	test(language.name + ' uses generated slots and preserves the untouched body', async (t) => {
		const engine = await language.createEngine({ nodeStorage: 'arena' });
		t.after(() => engine.dispose());
		const input = await engine.parse(source);
		const draft = editable(input);
		const result = draft.$with((d) => {
			const fn = d.statements[0];
			assert.equal(fn.name.text, 'foo');
			fn.name = engine.build.identifier('bar');
			assert.equal(fn.name.text, 'bar');
		});
		assert.equal(input.$render(), source);
		engine.release(input);
		await tick();
		assert.equal(result.$render().trim(), source.replace('foo', 'bar').trim());
		assert.equal(draft.stats.records, 2);
		assert.equal(draft.stats.runs, 1);
		engine.release(result);
		await tick();
		assert.equal(engine.diagnostics.arenaMemory().live, 0);
	});
}
