import assert from 'node:assert/strict';
import test from 'node:test';
import { Order } from './order.mjs';

test('sparse edits preserve occurrence identity and leave original ranges compact', () => {
	const order = new Order(6_400);
	assert.equal(order.pieces, 1);
	const value = {};
	const first = { value };
	const second = { value };
	order.splice(100, 0, first, second);
	assert.equal(order.pieces, 3);
	assert.equal(order.at(100), first);
	order.splice(100, 1);
	assert.equal(order.at(100), second);
	assert.equal(order.at(101), 100);
	order.splice(100, 1);
	assert.equal(order.pieces, 1);
	order.splice(100, 1);
	assert.equal(order.pieces, 2);
	assert.equal(order.at(100), 101);
	assert.equal(order.at(6_398), 6_399);
	assert.equal(order.at(6_399), undefined);
	order.splice(0, order.length);
	assert.equal(order.pieces, 0);
	order.splice(0, 0, first);
	assert.equal(order.at(0), first);
});

test('indexing and streaming agree with array splice after each edit', () => {
	let seed = 42;
	const pick = (n) => {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return Math.floor((seed / 2 ** 32) * n);
	};
	const expected = Array.from({ length: 128 }, (_, i) => i);
	const order = new Order(expected.length);
	for (let edit = 0; edit < 2_000; edit++) {
		const start = pick(expected.length + 1);
		const count = pick(Math.min(expected.length - start, 8) + 1);
		const tokens = Array.from({ length: pick(6) }, () => ({ value: pick(3) }));
		expected.splice(start, count, ...tokens);
		order.splice(start, count, ...tokens);
		assert.equal(order.length, expected.length);
		let i = 0;
		for (const item of order.entries()) {
			assert.equal(item, expected[i]);
			assert.equal(order.at(i), expected[i]);
			i++;
		}
		assert.equal(i, expected.length);
	}
});
