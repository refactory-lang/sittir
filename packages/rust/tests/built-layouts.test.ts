import { setFlagsFromString } from 'node:v8';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { writeUnitSides } from '../../common/src/sides.ts';
import rust from '../src/index.ts';

const onV8 = process.versions.bun === undefined;
if (onV8) setFlagsFromString('--allow-natives-syntax');
const haveSameMap = (onV8 ? new Function('a', 'b', 'return %HaveSameMap(a, b);') : undefined) as (a: object, b: object) => boolean;

const rs = await createEngine(rust, { nodeStorage: 'object' });
const holding = (engine: typeof rs, name: string) => engine.build.functionItem({ name: engine.build.identifier(name), parameters: engine.build.parameters(), body: engine.build.block() });
const placedIn = (engine: typeof rs, name: string) => holding(engine, name).name();

// A hidden class is V8's: no other engine has one to keep.
describe.skipIf(!onV8)('a built object node keeps the layout of its kind', () => {
	it('when trivia is written on it', () => {
		const statement = () => rs.build.expressionStatement.terminated(rs.build.identifier('x'));
		const commented = statement();
		commented.$update((draft) => {
			draft.$trivia.with({ leading: [rs.build.lineComment(' c')] });
		});
		expect(haveSameMap(statement(), commented)).toBe(true);
		const holder = holding(rs, 'y');
		holder.name().$update((draft) => {
			draft.$trivia.with({ trailing: [rs.build.lineComment(' d')] });
		});
		expect(haveSameMap(placedIn(rs, 'z'), holder.name())).toBe(true);
	});

	it('when unit sides are written on it', () => {
		const sided = rs.build.awaitExpression(rs.build.identifier('x'));
		writeUnitSides(sided, []);
		expect(haveSameMap(rs.build.awaitExpression(rs.build.identifier('y')), sided)).toBe(true);
	});
});

describe.skipIf(!onV8)('a built arena leaf keeps the layout of its kind', async () => {
	const ra = await createEngine(rust, { nodeStorage: 'arena' });

	it('when it is placed', () => {
		const placed = ra.build.identifier('x');
		ra.build.expressionStatement.terminated(placed);
		expect(haveSameMap(ra.build.identifier('y'), placed)).toBe(true);
	});

	it('when trivia is written through it, read from its holder', () => {
		const commented = placedIn(ra, 'z');
		commented.$update((draft) => {
			draft.$trivia.with({ leading: [ra.build.lineComment(' c')] });
		});
		expect(haveSameMap(placedIn(ra, 'w'), commented)).toBe(true);
	});
});
