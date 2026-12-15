// Run with node against a built workspace, optionally named by SITTIR_DIR.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = process.env.SITTIR_DIR ?? process.cwd();
const { default: rust } = await import(pathToFileURL(resolve(workspace, 'packages/rust/dist/index.js')));
const commentOf = (leaf) => leaf.$trivia.leading().find((entry) => typeof entry !== 'number');

async function measure(source, indices, explicit) {
	const engine = await rust.createEngine({ nodeStorage: 'arena' });
	try {
		const root = engine.parse(source);
		assert.equal(root.$errors.length, 0);
		const list = root.statements()[0].value();
		const leaves = indices.map((i) => list.at(i));
		const comments = leaves.map(commentOf);
		const elements = explicit ? leaves.map((leaf) => engine.build.identifier(leaf.$text())) : leaves;
		const dest = engine.build.arrayExpressionList({ elements });
		if (explicit) comments.forEach((comment, i) => dest.at(i).$trivia.leading(comment));
		const expected = dest.$render();
		engine.release(root);
		const kept = engine.diagnostics.arenaMemory();
		assert.equal(dest.$render(), expected);
		indices.forEach((index, i) => {
			const surviving = commentOf(dest.at(i));
			assert.equal(dest.at(i).$text(), `v${index}`);
			assert.equal(surviving.$render(), `/* c${index} */`);
			if (explicit) assert.ok(surviving.$equals(comments[i]));
		});
		engine.release(dest);
		assert.equal(engine.diagnostics.arenaMemory().live, 0);
		return kept;
	} finally {
		engine.dispose();
	}
}

for (const items of [800, 1600, 3200, 6400, 12800, 25600]) {
	const contents = Array.from({ length: items }, (_, i) => `/* c${i} */ v${i}`).join(', ');
	const source = `const A: [u8; ${items}] = [${contents}];\n`;
	const selections = {
		first: [0],
		last: [items - 1],
		adjacent: Array.from({ length: 32 }, (_, i) => i),
		scattered: Array.from({ length: 32 }, (_, i) => Math.floor((i * (items - 1)) / 31))
	};
	for (const [selection, indices] of Object.entries(selections)) {
		const placed = await measure(source, indices, false);
		const attached = await measure(source, indices, true);
		console.log(JSON.stringify({ items, selection, indices, sourceBytes: Buffer.byteLength(source), placed, attached }));
	}
}
