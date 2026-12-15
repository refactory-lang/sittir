// Run with node against a built workspace, optionally named by SITTIR_DIR.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = process.env.SITTIR_DIR ?? process.cwd();
const { default: rust } = await import(pathToFileURL(resolve(workspace, 'packages/rust/dist/index.js')));
const commentOf = (leaf) => leaf.$trivia.leading().find((entry) => typeof entry !== 'number');

async function measure(source, index, explicit) {
	const engine = await rust.createEngine({ nodeStorage: 'arena' });
	try {
		const root = engine.parse(source);
		assert.equal(root.$errors.length, 0);
		const leaf = root.statements()[0].value().at(index);
		const comment = commentOf(leaf);
		const item = explicit ? engine.build.identifier(leaf.$text()) : leaf;
		const dest = engine.build.arrayExpressionList({ elements: [item] });
		if (explicit) dest.at(0).$trivia.leading(comment);
		const expected = dest.$render();
		engine.release(root);
		const kept = engine.diagnostics.arenaMemory();
		const surviving = commentOf(dest.at(0));
		assert.equal(dest.$render(), expected);
		assert.equal(dest.at(0).$text(), `v${index}`);
		assert.equal(surviving.$render(), `/* c${index} */`);
		if (explicit) assert.ok(surviving.$equals(comment));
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
	for (const index of [0, items - 1]) {
		const placed = await measure(source, index, false);
		const attached = await measure(source, index, true);
		console.log(JSON.stringify({ items, index, sourceBytes: Buffer.byteLength(source), placed, attached }));
	}
}
