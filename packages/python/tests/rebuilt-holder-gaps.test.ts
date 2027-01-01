import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import { editedRender } from '../../common/tests/support/edited-render.ts';
import python from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(python, { nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(python, { nodeStorage: 'object' }))
};

const MOVED_ELSE = 'if b:\n    c\n  else:\n    if e:\n      f\n';

const partsOf = (engine: (typeof engines)[keyof typeof engines]) => {
	const [statement] = engine.parse(MOVED_ELSE).statements();
	if (statement === undefined || !engine.is.ifStatement(statement)) throw new Error('expected an if statement');
	const alternative = statement.alternative();
	if (alternative === undefined || !engine.is.elseClause(alternative)) throw new Error('expected an else clause');
	const body = alternative.body();
	if (!engine.is.suiteBlock(body)) throw new Error('expected an indented block');
	return { condition: statement.condition(), consequence: statement.consequence(), alternative, statements: [...body.block()] };
};

describe.each(Object.keys(engines) as (keyof typeof engines)[])('a holder laid out anew takes its gaps from the options, and each parsed node in it keeps its own bytes (%s storage)', (storage) => {
	const engine = engines[storage];

	it('lays a node framed by ERRORs on both sides with the options\' gap beside each ERROR', () => {
		const [tuple] = engine.parse('(x, =b=)\n').$query().$descendants.ofType(engine.kinds.Tuple);
		if (tuple === undefined) throw new Error('expected a tuple');
		const more = [...tuple.elements()!, engine.build.identifier('z')] as unknown as readonly [never, ...never[]];
		expect(String(tuple.$with.elements(...more).$render())).toBe('(x, =b=, z)');
		expect(String(engine.build.tuple(...more).$render())).toBe('(x, = b =, z)');
	});

	it('moves an untouched block with the clause that holds it, its later lines re-indented from its first', () => {
		const { condition, consequence, alternative } = partsOf(engine);
		expect(String(engine.build.ifStatement({ condition, consequence, alternative }).$render())).toBe('if b:\n    c\nelse:\n  if e:\n    f');
	});

	it('lays a new block\'s statement at the options\' depth, the untouched statement\'s later lines kept under its first', () => {
		const { condition, consequence, statements } = partsOf(engine);
		const alternative = engine.build.elseClause(engine.build.suiteBlock(...statements));
		expect(String(engine.build.ifStatement({ condition, consequence, alternative }).$render())).toBe('if b:\n    c\nelse:\n    if e:\n      f');
	});
});

describe.each(Object.keys(engines) as (keyof typeof engines)[])('a holder whose values stand where they stood keeps the source around them (%s storage)', (storage) => {
	it.each([
		['(x, =b=)\n', 'x'],
		[MOVED_ELSE, 'else:\n  if e:\n    f'],
		[MOVED_ELSE, '\n  if e:\n    f']
	])('%j, edited at %j', (source, text) => {
		expect(editedRender(engines[storage], source, text)).toBe(source);
	});
});
