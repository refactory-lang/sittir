import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setImmediate } from 'node:timers/promises';

assert.ok(global.gc, 'run with node --expose-gc');
const workspace = process.env.SITTIR_DIR ?? process.cwd();
const { default: rust } = await import(pathToFileURL(resolve(workspace, 'packages/rust/dist/index.js')));
const count = 20;
const bytes = 512 * 1024;

async function sample(engine) {
	await setImmediate();
	const native = engine.diagnostics.arenaMemory();
	for (let i = 0; i < 3; i++) global.gc();
	return { heap: process.memoryUsage().heapUsed, chunks: native.chunks, live: native.live };
}

function prepare(engine, kind, id, length) {
	const payload = Buffer.alloc(length, 97 + id).toString();
	if (kind === 'built') {
		const elements = [engine.build.identifier('x'), engine.build.identifier(payload)];
		return engine.build.arrayExpressionList({ elements });
	}
	const source = Buffer.from('fn f() {\n    a();\n    b();\n}\n// ' + payload + '\n').toString();
	const root = engine.parse(source);
	assert.equal(root.$errors.length, 0);
	if (kind === 'edited') root.statements()[0].body().statements()[1].$trivia.leading(engine.build.lineComment(' inserted'));
	return root;
}

function render(roots, kind, length) {
	for (const root of roots) {
		const text = root.$render();
		assert.ok(text.length >= length);
		assert.equal(text.includes('// inserted'), kind === 'edited');
	}
}

for (const kind of ['clean', 'edited', 'built']) {
	const engine = await rust.createEngine({ nodeStorage: 'arena' });
	try {
		for (let i = 0; i < 10; i++) {
			const root = prepare(engine, kind, i, 1024);
			render([root], kind, 1024);
			engine.release(root);
		}
		const start = await sample(engine);
		const roots = Array.from({ length: count }, (_, i) => prepare(engine, kind, i, bytes));
		const prepared = await sample(engine);
		render(roots, kind, bytes);
		const rendered = await sample(engine);
		render(roots, kind, bytes);
		const repeated = await sample(engine);
		for (const root of roots) engine.release(root);
		roots.length = 0;
		const released = await sample(engine);
		assert.equal(released.live, 0);
		console.log(JSON.stringify({ kind, bytes, count, start, prepared, rendered, repeated, released }));
	} finally {
		engine.dispose();
	}
}
