import { describe, expect, it } from 'vitest';
import typescript from '../src/index.ts';

describe('a query of a node typed as a union', () => {
	for (const nodeStorage of ['object', 'arena'] as const) {
		it(`narrows its descendants by kind, as a query of one node does (${nodeStorage})`, async () => {
			using engine = await typescript.createEngine({ nodeStorage });
			const tree = engine.parse('let x: Promise<Array<number>> = p;\n');
			const declarator = tree.$query().$descendants.ofType(engine.kinds.VariableDeclarator).find()!;
			const annotated = declarator.type()!;
			if (typeof annotated === 'number') throw new Error('the annotation reads as a keyword');
			const generics = [...engine.query(annotated).$descendants.ofType(engine.kinds.GenericType)];
			expect(generics.map((generic) => [generic.$type, generic.name().$type])).toEqual([[engine.kinds.GenericType, engine.kinds.Identifier]]);
		});
	}
});
