import { describe, expect, it } from 'vitest';
import python from '@sittir/python';
import { createEngine } from '../src/create-engine.ts';
import { portableBuilder } from '../src/portable/build.ts';
import { builtReadsAs, classifierOf, factsOf, modifierHolders, modifierHolds, otherTested, portableTextOf, readSlots, slotsOf } from '../src/portable/classify.ts';
import { portableReader } from '../src/portable/read.ts';
import { sharedEngine } from '../src/testing.ts';

const engine = await sharedEngine(() => createEngine(python, { api: 'strict' }));
const rows = engine.portable!;
const table = await (await python.load()).portableBuild!();

const PATH = 'pattern.expression.call.construct';

const read = portableReader({
	language: python.name,
	table,
	kindName: (kind) => engine.trivia.kindName(kind),
	classify: classifierOf(rows),
	factsOf: (node, container) => factsOf(rows, node, container),
	modifierHolds: (value, flag) => modifierHolds(rows, value, flag),
	modifiersOf: (kind) => Object.keys(rows.modifiers[kind] ?? {}),
	textOf: (value) => portableTextOf(rows, value),
	slotsOf: (node) => slotsOf(rows, node),
	readSlots: (node, path, flags) => readSlots(rows, node, path, flags),
	otherTested: (node, path) => otherTested(rows, node, path),
	modifierHolders: (node, flags) => modifierHolders(rows, node, flags)
});
const build = portableBuilder({
	language: python.name,
	table,
	builders: engine.build,
	kindName: (kind) => engine.trivia.kindName(kind),
	readsAs: (path, node) => builtReadsAs(rows, path, node)
});

const SOURCE = 'match p:\n    case Point(1, x=2):\n        pass\n';
const integer = (n: number) => ({ $path: 'literal.number.integer', $value: n });
const patternOf = (statements: unknown): unknown => ((statements as { statements: readonly { arms: readonly { pattern: unknown }[] }[] }).statements[0]!.arms[0]!.pattern);

describe('two routes that split one list by the kind each item seats', () => {
	it('read each item into the route whose kinds its seat holds, in the list order', () => {
		expect(patternOf(read(engine.parse(SOURCE)))).toMatchObject({
			$path: PATH,
			arguments: [integer(1)],
			fields: [{ $path: 'pattern.element.struct.field', member: 'x', pattern: integer(2) }]
		});
	});

	it('build the items back into the one list, the earlier route first', () => {
		expect(String(engine.render(build(read(engine.parse(SOURCE)) as never) as never))).toBe(SOURCE);
	});
});
