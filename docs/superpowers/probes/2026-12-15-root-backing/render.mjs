import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = process.env.SITTIR_DIR ?? process.cwd();
const { default: rust } = await import(pathToFileURL(resolve(workspace, 'packages/rust/dist/index.js')));
const source = Array.from({ length: 1024 }, (_, i) => `fn f${i}() {\n    a();\n    b();\n}\n`).join('');
const edge = source.replaceAll('    a();', '    let y = &mut x;').replaceAll('}\nfn', '}\n\nfn');
const ids = Array.from({ length: 6400 }, (_, i) => 'v' + i);
const rows = {};

function parsed(engine, count) {
	const root = engine.parse(source);
	const functions = root.statements();
	for (let i = 0; i < count; i++) {
		const slot = count === 1 ? 512 : i * 32;
		functions[slot].body().statements()[1].$trivia.leading(engine.build.lineComment(' edited'));
	}
	const expected = source.replace(/fn f(\d+)\(\) \{\n    a\(\);\n/g, (line, n) =>
		(count === 1 ? Number(n) === 512 : count && n % 32 === 0) ? line + '    // edited\n' : line
	);
	return [root, expected];
}

const cases = {
	clean: (engine) => parsed(engine, 0),
	one: (engine) => parsed(engine, 1),
	scattered: (engine) => parsed(engine, 32),
	edge(engine) {
		const root = engine.parse(edge);
		const block = root.statements()[512].body();
		const x = [...block.$query().$descendants.ofType(engine.kinds.Identifier)].find((leaf) => leaf.$text() === 'x');
		x.$trivia.trailing(engine.build.blockComment(engine.build.blockCommentRegular(' edge ')));
		return [root, edge.replace('fn f512() {\n    let y = &mut x;', 'fn f512() {\n    let y = &mut x /* edge */;')];
	},
	built(engine) {
		const elements = ids.map((id) => engine.build.identifier(id));
		return [engine.build.arrayExpressionList({ elements }), '[' + ids.join(', ') + ']'];
	}
};

for (const [name, prepare] of Object.entries(cases)) {
	const engine = await rust.createEngine({ nodeStorage: 'arena' });
	const row = { first: [], repeat: [] };
	try {
		for (let sample = -2; sample < 7; sample++) {
			const [root, expected] = prepare(engine);
			const start = performance.now();
			const text = root.$render();
			const first = performance.now() - start;
			assert.equal(text === expected, true, name + ' first output differs');
			const then = performance.now();
			let again;
			for (let i = 0; i < 5; i++) again = root.$render();
			const repeat = (performance.now() - then) / 5;
			assert.equal(again === text, true, name + ' repeat output differs');
			if (sample >= 0) {
				row.first.push(first);
				row.repeat.push(repeat);
			}
			row.hash = createHash('sha256').update(text).digest('hex');
			engine.release(root);
			assert.equal(engine.diagnostics.arenaMemory().live, 0);
		}
		rows[name] = row;
	} finally {
		engine.dispose();
	}
}
console.log(JSON.stringify(rows));
