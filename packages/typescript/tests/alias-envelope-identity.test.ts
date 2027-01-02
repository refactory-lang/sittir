import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import typescript from '../src/index.ts';

const ts = await createEngine(typescript, { nodeStorage: 'object' });

type Node = { readonly $type: number; readonly _content?: unknown };
type Pair = Node & { key(): Node };
type Assignment = Node & { right(): { properties(): readonly Pair[] } };

function keysOf(source: string): readonly Node[] {
	const statement = ts.parse(source).statements()[0] as unknown as { expression(): Assignment };
	return statement
		.expression()
		.right()
		.properties()
		.map((pair) => pair.key());
}

describe('a property name is the identifier at its slot', () => {
	it.each([
		["x = { type: 'css' };\n", 'type'],
		['x = { a: 1 };\n', 'a']
	])('reads the key of %j as an identifier, keyword-spelled or not', (source, word) => {
		const [key] = keysOf(source) as readonly (Node & { readonly $text: () => string })[];
		expect(key!.$type).toBe(ts.kinds.Identifier);
		expect(key!.$text()).toBe(word);
	});

	it('renders both back to their source', () => {
		const source = "x = { type: 'css', a: 1 };\n";
		expect(ts.parse(source).$render()).toBe(source);
	});
});

describe.each(['object', 'arena'] as const)('an alias envelope and its own content (%s storage)', (nodeStorage) => {
	it('are not $equals, and each is one object along its own route and $equals along another', async () => {
		const engine = await createEngine(typescript, { nodeStorage });
		try {
			const root = engine.parse('a = 1;\n');
			const declaration = root.statements()[0];
			if (declaration === undefined || !engine.is.expressionStatement(declaration)) throw new Error('expected an expression statement');
			const assignment = declaration.expression();
			if (typeof assignment === 'number' || !engine.is.assignmentExpression(assignment)) throw new Error('expected an assignment');
			const envelope = assignment.left();
			if (!engine.is.lhsExpression(envelope)) throw new Error('expected an assignment target');
			const content = envelope.content();
			expect(envelope.$equals(content)).toBe(false);
			expect((content as unknown as { $equals(other: unknown): boolean }).$equals(envelope)).toBe(false);
			expect(assignment.left()).toBe(envelope);
			expect(envelope.content()).toBe(content);
			const queried = [...root.$query().$descendants.ofType(engine.kinds.LhsExpression)];
			expect(queried.filter((node) => node.$equals(envelope))).toHaveLength(1);
			expect(queried.some((node) => node.$equals(content as never))).toBe(false);
		} finally {
			engine.dispose();
		}
	});
});

describe('edits on a flat alias display', () => {
	it.each(['object', 'arena'] as const)('%s: edits the display through its own setters and keeps the id it shows', async (nodeStorage) => {
		const engine = await createEngine(typescript, { nodeStorage });
		try {
			const root = engine.parse('interface A extends B.C { x: number }\nlet b = 1;\n');
			const declaration = root.statements()[0];
			if (declaration === undefined || !engine.is.interfaceDeclaration(declaration))
				throw new Error('expected an interface declaration');
			const [base] = declaration.extendsTypeClause() ?? [];
			if (base === undefined || !engine.is.qualifiedIdentifier(base)) throw new Error('expected a dotted base');
			const edited = base.$with.name(engine.build.identifier('D'));
			expect(edited.$type).toBe(engine.kinds.QualifiedIdentifier);
			expect(edited.$render()).toBe('B.D');
			const out = declaration.$with.extendsTypeClause([edited]).$render();
			expect(out).toBe('interface A extends B.D { x: number }');
			expect(engine.parse(out).$errors).toEqual([]);
			expect(root.$render()).toBe('interface A extends B.C { x: number }\nlet b = 1;\n');
		} finally {
			engine.dispose();
		}
	});
});
