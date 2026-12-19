import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { setImmediate as tick } from 'node:timers/promises';
import rust from '../../../../../packages/rust/dist/index.js';
import { editable } from './draft.mjs';

const engine = await rust.createEngine({ nodeStorage: 'arena' });
const { build: b } = engine;
const x = b.identifier('x');
const y = b.identifier('y');

async function measure(size, changes) {
	const input = b.arrayExpression(Array(size).fill(x));
	const facade = editable(input);
	const expected = '[' + [...Array(size - changes).fill('x'), ...Array(changes).fill('y')].join(', ') + ']';
	const original = input.$render();
	const methods = {
		setter() {
			const items = input.elements().slice();
			for (let i = size - changes; i < size; i++) items[i] = y;
			return input.$with.elements(...items);
		},
		draft() {
			return facade.$with((d) => {
				const items = d.elements;
				for (let i = size - changes; i < size; i++) items[i] = y;
			});
		}
	};
	const samples = { setter: [], draft: [] };
	for (let i = 0; i < 26; i++) {
		const order = Object.keys(methods);
		if (i % 2) order.reverse();
		for (const method of order) {
			const start = performance.now();
			const result = methods[method]();
			const elapsed = performance.now() - start;
			if (i >= 6) samples[method].push(elapsed);
			assert.equal(result.$render(), expected);
			assert.equal(input.$render(), original);
			engine.release(result);
			await tick();
		}
	}
	const median = (xs) => {
		xs.sort((a, b) => a - b);
		return ((xs[9] + xs[10]) / 2).toFixed(3);
	};
	console.log(size, changes, median(samples.setter), median(samples.draft));
	engine.release(input);
	await tick();
	assert.equal(engine.diagnostics.arenaMemory().live, 0);
}

try {
	console.log('items changes setter_ms draft_ms');
	for (const size of [64, 1024, 6400]) {
		for (const changes of [1, 8]) await measure(size, changes);
	}
} finally {
	engine.dispose();
}
