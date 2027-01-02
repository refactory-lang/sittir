import assert from 'node:assert/strict';
import test from 'node:test';
import { STEPPED_FUNCTIONS, steppedFunctions } from './modifier-steps.mjs';

const engineWith = (steps) => {
	const live = new Set();
	const calls = { listed: 0, stepped: 0 };
	const made = (way) => (input) => {
		calls[way]++;
		assert.deepEqual(input.$modifiers, way === 'listed' ? ['async', 'unsafe'] : undefined);
		const node = { [Symbol.dispose]: () => live.delete(node) };
		live.add(node);
		return node;
	};
	const stepped = made('stepped');
	const declaration = { function: { public: Object.assign(made('listed'), steps ? { async: { unsafe: stepped } } : {}), ...(steps ? { async: { public: { unsafe: stepped } } } : {}) } };
	return { live, calls, engine: { build: { declaration }, render: () => 'pub async unsafe fn f() {}' } };
};

// A node that stays until the collector finds it makes a later batch pay for
// an earlier one.
test('a batch builds by the steps and disposes what it built', () => {
	const { live, calls, engine } = engineWith(true);
	steppedFunctions(engine).timed();
	assert.deepEqual(calls, { listed: STEPPED_FUNCTIONS, stepped: 2 * STEPPED_FUNCTIONS });
	assert.equal(live.size, 0);
});

test('a version without the steps names the modifiers in the structure', () => {
	const { live, calls, engine } = engineWith(false);
	assert.deepEqual(Object.keys(steppedFunctions(engine).timed().steps), ['listedMs', 'heldMs', 'writtenMs']);
	assert.deepEqual(calls, { listed: 3 * STEPPED_FUNCTIONS, stepped: 0 });
	assert.equal(live.size, 0);
});
