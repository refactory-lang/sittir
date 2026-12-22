import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate as tick } from 'node:timers/promises';
import rust from '../../../../../packages/rust/dist/index.js';
import { editable } from './draft.mjs';

async function setup(t) {
	const engine = await rust.createEngine({ nodeStorage: 'arena' });
	t.after(() => engine.dispose());
	return { engine, b: engine.build };
}

test('read-only callback returns the exact input and leaves its slot cache cold', async (t) => {
	const { engine } = await setup(t);
	const input = await engine.parse('fn foo(a: i32, b: i32) {}');
	const draft = editable(input);
	assert.equal(input.$cache, undefined);
	const result = draft.$with((file) => {
		const fn = file.statements[0];
		assert.equal(fn, file.statements[0]);
		assert.equal(fn.name.text, 'foo');
		assert.equal(fn.parameters.length, 2);
		assert.equal(fn.parameters[1].name.text, 'b');
		assert.equal(fn.parameters[2], undefined);
	});
	assert.equal(result, input);
	assert.equal(input.$cache, undefined);
	assert.equal(draft.stats.itemReads, 2);
	assert.equal(draft.stats.runs, 0);
	assert.equal(draft.stats.records, 0);
});

test('getter follows the occurrence through splice, each ancestor publishes once', async (t) => {
	const { engine, b } = await setup(t);
	const source = 'fn foo(a: i32, b: i32) { let c = a; }';
	const input = await engine.parse(source);
	const draft = editable(input);
	const next = draft.$with((file) => {
		const fn = file.statements[0];
		const second = fn.parameters[1];
		const first = fn.parameters[0];
		fn.parameters.splice(0, 1);
		assert.throws(() => {
			first.name = b.identifier('stale');
		}, /Removed/);
		assert.equal(fn.parameters[0], second);
		second.name = b.identifier('newArg');
		assert.equal(fn.parameters[0].name.text, 'newArg');
		fn.name = b.identifier('temporary');
		fn.name = b.identifier('renamed');
		fn.async = true;
		fn.body.statements[0].name = b.identifier('local');
	});
	assert.equal(draft.stats.runs, 3);
	assert.equal(draft.stats.records, 8);
	assert.equal(input.$render(), source);
	engine.release(input);
	await tick();
	assert.equal(next.$render().replace(/\s+/g, ' ').trim(), 'async fn renamed(newArg: i32) { let local = a; }');
	assert.equal(next.statements()[0].parameters()[0].name().$text(), 'newArg');
	engine.release(next);
});

test('only the edited occurrence changes when two slots have the same address', async (t) => {
	const { engine, b } = await setup(t);
	const child = b.arrayExpression([b.identifier('x')]);
	const original = b.arrayExpression([child, child]);
	const draft = editable(original);
	const next = draft.$with((array) => {
		assert.notEqual(array.elements[0], array.elements[1]);
		array.elements[1].elements[0] = b.identifier('z');
	});
	assert.equal(next.$render(), '[[x], [z]]');
	assert.equal(original.$render(), '[[x], [x]]');
	engine.release(next);
	await tick();
	assert.equal(original.$render(), '[[x], [x]]');
	engine.release(original);
});

test('a fresh or copied parameter gets its stored envelope at publication', async (t) => {
	const { engine, b } = await setup(t);
	const file = await engine.parse('fn f(a: i32) {}');
	const fn = file.statements()[0];
	const original = fn.parameters()[0];
	const extra = b.parameter({ name: b.identifier('b'), type: original.type() });
	const updated = editable(fn).$with((d) => {
		d.parameters.splice(1, 0, extra, original);
		d.parameters[2].name = b.identifier('c');
		assert.equal(d.parameters[2].name.text, 'c');
	});
	assert.equal(updated.$render().trim(), 'fn f(a: i32, b: i32, c: i32) {}');
	assert.equal(fn.$render().trim(), 'fn f(a: i32) {}');
	assert.equal(extra.$render(), 'b: i32');
});

test('6,400 items, one draft item read, eight writes and one published run', async (t) => {
	const { engine, b } = await setup(t);
	const original = b.arrayExpression(Array(6400).fill(b.identifier('x')));
	const draft = editable(original);
	const live = () => engine.diagnostics.arenaMemory().live;
	const before = live();
	const y = b.identifier('y');
	const next = draft.$with((d) => {
		assert.equal(d.elements.length, 6400);
		assert.equal(d.elements[6399].text, 'x');
		for (let i = 6392; i < 6400; i++) d.elements[i] = y;
		assert.equal(live(), before);
	});
	assert.deepEqual(draft.stats, { views: 2, slotReads: 2, itemReads: 1, records: 2, runs: 1, itemsWritten: 6400 });
	assert.equal(next[6391].$text(), 'x');
	assert.equal(next[6399].$text(), 'y');
	assert.equal(original[6399].$text(), 'x');
	assert.equal(next.$render(), '[' + [...Array(6392).fill('x'), ...Array(8).fill('y')].join(', ') + ']');
	engine.release(next);
	await tick();
	assert.equal(live(), before);
	engine.release(original);
	await tick();
	assert.equal(live(), 0);
});

test('revocation also covers an extracted method and a throwing callback', async (t) => {
	const { b } = await setup(t);
	const input = b.arrayExpression([b.identifier('x')]);
	const draft = editable(input);
	let root, list, splice, old;
	assert.throws(
		() =>
			draft.$with((d) => {
				root = d;
				list = d.elements;
				splice = list.splice;
				old = list[0];
				list[0] = b.identifier('other');
				assert.throws(() => old.text, /Removed/);
				throw new Error('abort');
			}),
		/abort/
	);
	assert.equal(draft.stats.records, 0);
	assert.equal(input.$render(), '[x]');
	assert.throws(() => root.elements, /Expired/);
	assert.throws(() => list.length, /revoked/);
	assert.throws(() => splice(0, 1), /Expired/);
	assert.throws(() => draft.$with(async () => {}), /synchronous/);
	assert.throws(() => draft.$with((d) => d), /return nothing/);
	draft.$with((d) => {
		root = d;
	});
	assert.throws(() => root.elements, /Expired/);
});

test('invalid values, stale roots and unsupported trivia fail before publication', async (t) => {
	const { engine, b } = await setup(t);
	const foreign = await setup(t);
	const input = await engine.parse('fn foo(x: i32) {}');
	const draft = editable(input);
	assert.throws(
		() =>
			draft.$with((d) => {
				d.statements[0].name = foreign.b.identifier('y');
			}),
		/same-engine/
	);
	assert.throws(
		() =>
			draft.$with((d) => {
				d.statements[0].name = b.integerLiteral('1');
			}),
		/Unsupported/
	);
	assert.throws(
		() =>
			draft.$with((d) => {
				d.statements[0].parameters[0] = b.identifier('y');
			}),
		/parameter/
	);
	assert.throws(
		() =>
			draft.$with((d) => {
				d.statements[1] = input;
			}),
		/bounds/
	);
	assert.equal(input.$render(), 'fn foo(x: i32) {}');
	const commented = await engine.parse('/* keep */ fn foo() {}');
	const guarded = editable(commented);
	assert.throws(
		() =>
			guarded.$with((d) => {
				d.statements[0].name = b.identifier('bad');
			}),
		/Trivia/
	);
	assert.equal(guarded.stats.records, 0);
	assert.equal(commented.$render(), '/* keep */ fn foo() {}');
	assert.throws(
		() =>
			draft.$with(() => {
				engine.release(input);
			}),
		/released|no count/
	);
});

test('empty optional runs are created and removed without a zero-item repeat1 record', async (t) => {
	const { engine, b } = await setup(t);
	const empty = await engine.parse('fn f() {}');
	const donor = await engine.parse('fn g(a: i32) {}');
	const parameter = donor.statements()[0].parameters()[0];
	const added = editable(empty).$with((d) => {
		const items = d.statements[0].parameters;
		assert.equal(items.length, 0);
		items.splice(0, 0, parameter);
		assert.equal(items[0].name.text, 'a');
	});
	engine.release(donor);
	await tick();
	assert.equal(added.$render().trim(), 'fn f(a: i32) {}');
	const cleared = editable(added).$with((d) => {
		d.statements[0].parameters.splice(0, 1);
	});
	assert.equal(cleared.$render().trim(), 'fn f() {}');
	const array = b.arrayExpression([]);
	const full = editable(array).$with((d) => {
		d.elements.splice(0, 0, b.identifier('first'));
	});
	assert.equal(full.$render(), '[first]');
	assert.equal(
		editable(full)
			.$with((d) => {
				d.elements.splice(0, 1);
			})
			.$render(),
		'[]'
	);
});

test('fixed-slot edits reuse unrelated list runs and survive a second publication', async (t) => {
	const { engine, b } = await setup(t);
	const source = 'fn foo(a: i32) { let x = a; }';
	const file = await engine.parse(source);
	const fn = editable(file.statements()[0]);
	const first = fn.$with((d) => {
		assert.equal(d.parameters[0].name.text, 'a');
		d.name = b.identifier('first');
	});
	assert.equal(fn.stats.runs, 0);
	assert.equal(fn.stats.records, 1);
	const second = editable(first).$with((d) => {
		d.name = b.identifier('second');
	});
	engine.release(first);
	engine.release(file);
	await tick();
	assert.equal(second.$render().trim(), source.replace('foo', 'second'));
	engine.release(second);
	await tick();
	assert.equal(engine.diagnostics.arenaMemory().live, 0);
});
