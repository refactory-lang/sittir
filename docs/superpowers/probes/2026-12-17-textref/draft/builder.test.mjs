import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import test from 'node:test';
import rust from '../../../../../packages/rust/dist/index.js';
import typescript from '../../../../../packages/typescript/dist/index.js';
import python from '../../../../../packages/python/dist/index.js';
import { editable } from './draft.mjs';

for (const [language, source] of [
	[rust, 'fn foo() {}'],
	[typescript, 'function foo() {}'],
	[python, 'def foo():\n    pass\n']
]) {
	test(language.name + ' validates shorthand and explicit draft identifiers like the ordinary builder', async (t) => {
		const engine = await language.createEngine({ nodeStorage: 'arena' });
		t.after(() => engine.dispose());
		const file = await engine.parse(source);
		const fn = file.statements()[0];
		const edit = editable(fn);
		const original = fn.$render();
		const before = engine.diagnostics.arenaMemory();
		const leaf = engine.build.identifier('renamed');
		assert.equal(leaf.$engine(), engine);
		assert.equal(leaf.$text(), 'renamed');
		assert.deepEqual(engine.diagnostics.arenaMemory(), before);
		for (const text of ['renamed', 'café', '', '1bad', 'a b', 'class', 'return', 'match', 'r#type']) {
			let ordinary;
			try {
				ordinary = engine.build.identifier(text);
			} catch (e) {
				assert.match(e.message, /identifier/);
			}
			if (!ordinary) {
				assert.equal(
					edit.$with((draft) => {
						const build = edit.build.scope(draft);
						assert.throws(() => {
							draft.name = text;
						}, /identifier/);
						assert.throws(() => build.identifier(text), /identifier/);
						assert.equal(draft.name.text, 'foo');
					}),
					fn
				);
				continue;
			}
			let explicit;
			try {
				explicit = fn.$with.name(ordinary);
			} catch (error) {
				assert.match(error.message, /reserved word/);
				assert.equal(
					edit.$with((d) => {
						const build = edit.build.scope(d);
						const value = build.identifier(text);
						assert.throws(() => {
							d.name = text;
						}, /identifier/);
						assert.throws(() => {
							d.name = value;
						}, /identifier/);
						assert.throws(() => {
							d.name = ordinary;
						}, /identifier/);
						assert.equal(d.name.text, 'foo');
					}),
					fn
				);
				continue;
			}
			const changed = edit.$with((draft) => {
				draft.name = text;
			});
			assert.equal(edit.stats.views, 1);
			assert.equal(edit.stats.slotReads, 0);
			const viaBuilder = edit.$with((draft) => {
				const build = edit.build.scope(draft);
				draft.name = build.identifier(text);
			});
			for (const result of [changed, viaBuilder]) {
				assert.equal(result.$render(), explicit.$render());
				assert.equal(result.name().$text(), text);
				assert.equal(result.name().$type, leaf.$type);
				engine.release(result);
			}
			engine.release(explicit);
		}
		assert.equal(fn.$render(), original);
	});
}

test('scoped construction is deferred, including composites inserted more than once', async (t) => {
	const engine = await rust.createEngine({ nodeStorage: 'arena' });
	t.after(() => engine.dispose());
	const file = await engine.parse('fn foo() {}');
	const fn = file.statements()[0];
	const edit = editable(fn);
	const before = engine.diagnostics.arenaMemory();
	let escaped, saved;
	const next = edit.$with((d) => {
		const build = edit.build.scope(d);
		saved = build.identifier;
		escaped = build.identifier('Count');
		const config = { name: 'arg', type: escaped };
		const parameter = build.parameter(config);
		config.name = 'unrelated';
		d.parameters.splice(0, 0, parameter, parameter);
		assert.equal(d.parameters[0].name.text, 'arg');
		assert.equal(d.parameters[0].type.text, 'Count');
		d.parameters[1].name = 'other';
		d.body.statements.splice(0, 0, build.letDeclaration({ name: 'total', value: build.identifier('arg') }));
		d.name = 'discarded';
		const prior = d.name;
		d.name = 'renamed';
		assert.throws(() => prior.text, /Removed/);
		assert.equal(d.name.text, 'renamed');
		assert.deepEqual(engine.diagnostics.arenaMemory(), before);
	});
	assert.throws(() => saved('oops'), /Expired/);
	assert.throws(
		() =>
			edit.$with((d) => {
				d.name = escaped;
			}),
		/foreign|expired/i
	);
	assert.equal(fn.$render().trim(), 'fn foo() {}');
	engine.release(file);
	await tick();
	assert.equal(next.$render().replace(/\s+/g, ' ').trim(), 'fn renamed(arg: Count, other: Count) { let total = arg; }');
	engine.release(next);
	await tick();
	assert.equal(engine.diagnostics.arenaMemory().live, 0);
});

test('unused, overwritten, foreign and aborted builds never publish', async (t) => {
	const engine = await rust.createEngine({ nodeStorage: 'arena' });
	t.after(() => engine.dispose());
	const file = await engine.parse('fn foo() {}');
	const edit = editable(file.statements()[0]);
	const before = engine.diagnostics.arenaMemory();
	edit.$with((d) => {
		const build = edit.build.scope(d);
		const value = build.identifier('old');
		build.parameter({ name: 'unused', type: value });
		assert.throws(() => build.parameter({ name: 'oops' }), /type/);
		assert.throws(() => {
			d.body = 'not a name';
		}, /string|identifier/);
		assert.throws(() => {
			d.body = value;
		}, /Unsupported/);
		assert.throws(
			() =>
				edit.$with((v) => {
					v.name = value;
				}),
			/foreign|expired/i
		);
	});
	assert.equal(edit.stats.records, 0);
	assert.throws(
		() =>
			edit.$with((d) => {
				const build = edit.build.scope(d);
				d.name = build.identifier('discarded');
				d.parameters.splice(0, 0, build.parameter({ name: 'arg', type: build.identifier('T') }));
				throw new Error('abort');
			}),
		/abort/
	);
	assert.equal(edit.stats.records, 0);
	assert.deepEqual(engine.diagnostics.arenaMemory(), before);
	const result = edit.$with((d) => {
		const build = edit.build.scope(d);
		d.parameters.splice(0, 0, build.parameter({ name: 'a', type: build.identifier('T') }));
		d.parameters.splice(0, 1);
		d.name = 'finalName';
		assert.throws(() => {
			d.name = 'invalid name';
		}, /identifier/);
		assert.equal(d.name.text, 'finalName');
	});
	assert.equal(result.$render().trim(), 'fn finalName() {}');
	assert.equal(edit.stats.runs, 0);
	assert.equal(file.$render(), 'fn foo() {}');
});

test('scope binds one invocation and leaves the ordinary engine builder unchanged', async (t) => {
	const engine = await rust.createEngine({ nodeStorage: 'arena' });
	const other = await rust.createEngine({ nodeStorage: 'arena' });
	const objects = await rust.createEngine({ nodeStorage: 'object' });
	t.after(() => {
		engine.dispose();
		other.dispose();
		objects.dispose();
	});
	const file = await engine.parse('fn foo() {}');
	const fn = file.statements()[0];
	const edit = editable(fn);
	const foreign = editable(await other.parse('fn other() {}'));
	const make = objects.build;
	const param = make.parameter({ name: make.identifier('arg'), type: make.identifier('Count') });
	assert.equal(typeof param.$render, 'function');
	assert.equal(typeof param.$with.name, 'function');
	assert.equal(typeof param.$trivia, 'object');
	assert.throws(() => engine.build.parameters([param]), /storing nodes as object/);
	assert.throws(() => edit.build.scope(fn), /Expired/);
	let saved;
	const next = edit.$with((d) => {
		saved = d;
		const b = edit.build.scope(d);
		assert.equal(edit.build.scope(d.body), b);
		assert.throws(() => foreign.build.scope(d), /Foreign/);
		const old = engine.build.identifier('foo');
		assert.equal(old.$engine(), engine);
		assert.equal(old.$text(), 'foo');
		const { identifier } = b;
		const name = identifier('nested');
		assert.equal(name.$render, undefined);
		edit.$with((inner) => {
			const local = edit.build.scope(inner);
			assert.notEqual(local, b);
			assert.throws(() => {
				inner.name = name;
			}, /Foreign/);
			assert.throws(() => {
				d.name = local.identifier('wrong');
			}, /Foreign/);
		});
		d.name = name;
	});
	assert.throws(() => edit.build.scope(saved), /Expired/);
	assert.equal(next.$render().trim(), 'fn nested() {}');
	assert.equal(fn.$render().trim(), 'fn foo() {}');
});
