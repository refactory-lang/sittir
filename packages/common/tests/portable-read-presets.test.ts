import { describe, expect, it } from 'vitest';
import rust from '@sittir/rust';
import { createEngine } from '../src/create-engine.ts';
import { classifierOf, modifierHolders, modifierHolds, hasKind, otherTested, portableTextOf, readSlots, slotsOf } from '../src/portable/classify.ts';
import { portableReader, type PortableCarry } from '../src/portable/read.ts';

const engine = await createEngine(rust, { api: 'strict' });
const rows = engine.portable!;
const table = await (await rust.load()).portableBuild!();
const classify = classifierOf(rows);
const read = portableReader({
	language: rust.name,
	kindName: (kind) => engine.trivia.kindName(kind),
	table,
	factsOf: () => [],
	classify: (value) => (hasKind(value) && value.$type === rust.kinds.StringLiteral ? 'literal.string' : classify(value)),
	modifierHolds: (value, flag) => modifierHolds(rows, value, flag),
	modifiersOf: (kind) => Object.keys(rows.modifiers[kind] ?? {}),
	textOf: (value) => portableTextOf(rows, value),
	slotsOf: (node) => slotsOf(rows, node),
	readSlots: (node, path, flags) => readSlots(rows, node, path, flags),
	otherTested: (node, path) => otherTested(rows, node, path),
	modifierHolders: (node, flags) => modifierHolders(rows, node, flags)
});

describe('the portable read of an arm whose presets the node contradicts', () => {
	it('carries the node instead of reading it through an arm that would rebuild it differently', () => {
		const carries: { readonly text: string; readonly carry: PortableCarry }[] = [];
		read(engine.parse('fn f() {\n    let c = c"foo";\n    let s = "x";\n}\n'), (node, carry) => carries.push({ text: String(engine.render(node as never)), carry }));
		expect(carries).toEqual([{ text: 'c"foo"', carry: { reason: 'preset' } }]);
	});
});
