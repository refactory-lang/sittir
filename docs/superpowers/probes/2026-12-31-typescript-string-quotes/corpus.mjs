import assert from 'node:assert/strict';
import { Parser, Language } from 'web-tree-sitter';

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

await Parser.init();
const parser = new Parser();
parser.setLanguage(await Language.load("packages/typescript/.sittir/parser.wasm"));
const baseline = new Parser();
baseline.setLanguage(await Language.load(execFileSync('git', ['show', 'HEAD:packages/typescript/.sittir/parser.wasm'], { maxBuffer: 16 * 1024 * 1024 })));
const files = execFileSync('git', ['ls-files', '-z', 'packages/typescript/tests/*.ts'], { encoding: 'utf8' }).split('\0').filter(Boolean);
let compared = 0;
let pairs = 0;
let recovery = 0;
try {
	for (const file of files) {
		const source = readFileSync(file, 'utf8');
		const before = baseline.parse(source);
		const after = parser.parse(source);
		try {
			if (before.rootNode.hasError) {
				recovery++;
				continue;
			}
			assert.equal(after.rootNode.hasError, false, file);
			const old = before.rootNode.descendantsOfType(['string_double', 'string_single']);
			const current = after.rootNode.descendantsOfType('string').filter(n => n.isNamed);
			assert.equal(current.length, old.length, file);
			for (const [i, n] of current.entries()) {
				assert.equal(n.startIndex, old[i].startIndex, file);
				assert.equal(n.endIndex, old[i].endIndex, file);
				const q = old[i].type === 'string_double' ? '"' : "'";
				assert.equal(n.childForFieldName('open').text, q, file);
				assert.equal(n.childForFieldName('close').text, q, file);
				pairs++;
			}
			compared++;
		} finally {
			before.delete();
			after.delete();
		}
	}
	assert.ok(compared && pairs);
	console.log({ compared, pairs, recovery });
} finally {
	baseline.delete();
	parser.delete();
}
