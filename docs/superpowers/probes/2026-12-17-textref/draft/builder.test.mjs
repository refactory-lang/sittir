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
					edit.$with((draft, build) => {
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
					edit.$with((d, build) => {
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
			const viaBuilder = edit.$with((draft, build) => {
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
	const next = edit.$with((d, build) => {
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
	edit.$with((d, build) => {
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
			edit.$with((d, build) => {
				d.name = build.identifier('discarded');
				d.parameters.splice(0, 0, build.parameter({ name: 'arg', type: build.identifier('T') }));
				throw new Error('abort');
			}),
		/abort/
	);
	assert.equal(edit.stats.records, 0);
	assert.deepEqual(engine.diagnostics.arenaMemory(), before);
	const result = edit.$with((d, build) => {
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

test('each callback has its own builders and leaves ordinary engine builders unchanged', async (t) => {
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
	const foreign = editable((await other.parse('fn other() {}')).statements()[0]);
	const make = objects.build;
	const param = make.parameter({ name: make.identifier('arg'), type: make.identifier('Count') });
	assert.equal(typeof param.$render, 'function');
	assert.equal(typeof param.$with.name, 'function');
	assert.equal(typeof param.$trivia, 'object');
	assert.throws(() => engine.build.parameters([param]), /storing nodes as object/);
	assert.equal('build' in edit, false);
	let saved;
	const next = edit.$with((d, build) => {
		saved = build;
		assert.equal('$build' in d, false);
		assert.equal('scope' in build, false);
		const old = engine.build.identifier('foo');
		assert.equal(old.$engine(), engine);
		assert.equal(old.$text(), 'foo');
		const { identifier } = build;
		const name = identifier('nested');
		assert.equal(name.$render, undefined);
		for (const target of [edit, foreign]) {
			let innerBuilder;
			target.$with((inner, local) => {
				innerBuilder = local;
				assert.notEqual(local, build);
				assert.throws(() => {
					inner.name = name;
				}, /Foreign/);
				assert.throws(() => {
					d.name = local.identifier('wrong');
				}, /Foreign/);
			});
			assert.throws(() => innerBuilder.identifier('late'), /Expired/);
		}
		d.name = name;
	});
	assert.throws(() => saved.identifier('late'), /Expired/);
	assert.equal(next.$render().trim(), 'fn nested() {}');
	assert.equal(fn.$render().trim(), 'fn foo() {}');
});

test('destructured builders work with a default parameter and expire on either exit', async (t) => {
	const engine = await rust.createEngine({ nodeStorage: 'arena' });
	t.after(() => engine.dispose());
	const file = await engine.parse('fn foo() {}');
	const edit = editable(file.statements()[0]);
	let saved;
	const next = edit.$with((draft, { parameter, identifier } = {}) => {
		saved = identifier;
		draft.parameters.splice(0, 0, parameter({ name: 'count', type: identifier('Count') }));
		draft.name = 'renamed';
	});
	assert.equal(next.$render().trim(), 'fn renamed(count: Count) {}');
	assert.throws(() => saved('late'), /Expired/);
	assert.throws(() => {
		edit.$with((draft, { identifier }) => {
			saved = identifier;
			draft.name = identifier('aborted');
			throw new Error('abort');
		});
	}, /abort/);
	assert.throws(() => saved('late'), /Expired/);
	assert.equal(file.$render(), 'fn foo() {}');
});

test('object parameter slots and staged parameters agree before and after publication', async (t) => {
	const objects = await rust.createEngine({ nodeStorage: 'object' });
	const arena = await rust.createEngine({ nodeStorage: 'arena' });
	t.after(() => {
		objects.dispose();
		arena.dispose();
	});
	const file = await arena.parse('fn foo() {}');
	const edit = editable(file.statements()[0]);
	for (const mutable of [false, true]) {
		const name = objects.build.identifier('arg');
		const type = objects.build.identifier('Count');
		const ordinary = objects.build.parameter({ mutable, name, type });
		const list = objects.build.parameters([ordinary]);
		assert.equal(ordinary._mutable, mutable);
		assert.equal(ordinary._name, name);
		assert.equal(ordinary._type, type);
		assert.equal(list._elements._item[0]._content, ordinary);

		const before = arena.diagnostics.arenaMemory();
		const next = edit.$with((draft, { identifier, parameter }) => {
			draft.parameters.splice(0, 0, parameter({ mutable, name: identifier('arg'), type: identifier('Count') }));
			const item = draft.parameters[0];
			assert.equal(item.mutable, ordinary._mutable);
			assert.equal(item.name.text, ordinary._name.$text());
			assert.equal(item.type.text, ordinary._type.$text());
			assert.deepEqual(arena.diagnostics.arenaMemory(), before);
		});
		assert.equal(next.$render().trim(), 'fn foo' + list.$render() + ' {}');
		arena.release(next);

		// Ordinary accessors cache a holder-specific view in the object slot.
		const view = ordinary.name();
		assert.notEqual(view, name);
		assert.equal(ordinary._name, view);
	}
});
