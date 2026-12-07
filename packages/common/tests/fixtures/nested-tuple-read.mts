// Run with `node --import tsx <objects|records> <levels>`: parses a rust type
// nesting tuple types <levels> deep at the default depth, walks to its
// innermost tuple, and prints one JSON line with the levels it walked and the
// innermost element's text. A child process, because a read too deep for the
// stack ends the process.
import rust from '../../../rust/src/index.ts';

const [construction, levelsArg] = process.argv.slice(2);
const levels = Number(levelsArg);
const rs = construction === 'objects' ? await rust.createEngine({ nodeStorage: 'object' }) : await rust.createEngine();
const statement = rs.parse(`type T = ${'('.repeat(levels)}u8${',)'.repeat(levels)};\n`).statements()[0];
if (statement === undefined || !rs.is.typeItem(statement)) throw new Error('expected a type item');
let node = statement.value();
let walked = 0;
while (rs.is.tupleType(node)) {
	const inner = node[0];
	if (inner === undefined) throw new Error('expected a tuple element');
	node = inner;
	walked += 1;
}
console.log(JSON.stringify({ walked, innermost: rs.render(node).toString() }));
rs.dispose();
