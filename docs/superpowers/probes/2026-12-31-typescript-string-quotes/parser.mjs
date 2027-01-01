import assert from 'node:assert/strict';
import { Language, Parser } from 'web-tree-sitter';

await Parser.init();
const parser = new Parser();
parser.setLanguage(await Language.load('packages/typescript/.sittir/parser.wasm'));

const contexts = [
	s => 'const x = ' + s + ';',
	s => 'type X = ' + s + ';',
	s => 'import x from ' + s + ';',
	s => 'const obj = { ' + s + ': 1 };',
	s => 'call(' + s + ');',
	s => 'const x = a[' + s + '];'
];

let accepted = 0;
let rejected = 0;
try {
	for (const wrap of contexts) {
		for (const q of ["'", '"']) {
			const other = q === '"' ? "'" : '"';
			for (const body of ['', 'abc', 'π🍎', other, '\\' + q, '\\\\', '\\n', '\\u0041', 'a' + other + 'b']) {
				const source = wrap(q + body + q);
				const tree = parser.parse(source);
				try {
					assert.equal(tree.rootNode.hasError, false, source);
					const strings = tree.rootNode.descendantsOfType('string');
					assert.equal(strings.length, 1, source);
					const [node] = strings;
					assert.equal(node.text, q + body + q, source);
					assert.equal(node.childForFieldName('open').text, q, source);
					assert.equal(node.childForFieldName('close').text, q, source);
					accepted++;
				} finally {
					tree.delete();
				}
			}
			for (const bad of [q + 'x' + other, q + 'x', q + 'x\\' + q]) {
				const source = wrap(bad);
				const tree = parser.parse(source);
				try {
					assert.equal(tree.rootNode.hasError, true, source);
					rejected++;
				} finally {
					tree.delete();
				}
			}
		}
	}
} finally {
	parser.delete();
}
console.log({ accepted, rejected });
