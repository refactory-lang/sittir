import assert from 'node:assert/strict';
import test from 'node:test';
import { PLAIN_NAMES, plainNames } from './plain-names.mjs';

// A name that stays until the collector finds it makes a later batch pay for
// an earlier one.
test('a batch disposes the names it built', () => {
	const live = new Set();
	let built = 0;
	const identifier = (text) => {
		built++;
		const node = { $text: () => text, [Symbol.dispose]: () => live.delete(node) };
		live.add(node);
		return node;
	};
	const engine = { build: { identifier } };
	plainNames(engine, engine).timed();
	assert.equal(built, 2 * PLAIN_NAMES);
	assert.equal(live.size, 0);
});
