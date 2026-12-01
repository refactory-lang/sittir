import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { writeUnitSides } from '@sittir/common/utils';
import { structureOf } from '../../../examples/helpers.ts';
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

describe('an alias envelope is seated by the kind the parser shows', () => {
	it('reads a keyword-spelled property name as an identifier inside the property_identifier envelope', () => {
		const [key] = keysOf("x = { type: 'css' };\n");
		expect(key!.$type).toBe(ts.kinds.PropertyIdentifier);
		const content = key!._content as { $type: number; $text: string };
		expect(content.$type).toBe(ts.kinds.Identifier);
		expect(content.$text).toBe('type');
	});

	it('keeps an identifier-spelled property name as a property_identifier around the identifier', () => {
		const [key] = keysOf('x = { a: 1 };\n');
		expect(key!.$type).toBe(ts.kinds.PropertyIdentifier);
		expect((key!._content as Node).$type).toBe(ts.kinds.Identifier);
	});

	it('renders both back to their source', () => {
		const source = "x = { type: 'css', a: 1 };\n";
		expect(ts.parse(source).$render()).toBe(source);
	});
});

describe("a trivia write on a content that shares its envelope's parser node", () => {
	it.each(['leading', 'trailing'] as const)('%s: the envelope unfolds and the written comment renders', (side) => {
		const root = ts.parse('type T = A;\nlet b = 1;\n');
		const declaration = root.statements()[0];
		if (declaration === undefined || !ts.is.typeAliasDeclaration(declaration)) throw new Error('expected a type alias');
		const envelope = declaration.value();
		if (!ts.is.typeIdentifier(envelope)) throw new Error('expected a type identifier');
		const content = envelope.content();
		expect(content).not.toBe(envelope);
		content.$trivia[side]('// c');
		const out = root.$render();
		expect(out).toContain('// c\n');
		expect(out.endsWith('let b = 1;\n')).toBe(true);
		expect(ts.parse(out).$errors).toEqual([]);
		const comments = (entries: readonly unknown[]) => entries.filter((entry) => typeof entry !== 'number');
		expect(comments(envelope.$trivia[side]())).toHaveLength(1);
		expect(content.$trivia[side]()).toEqual([]);
		expect(out.split('// c').length - 1).toBe(1);
		expect(JSON.stringify(structureOf(root.$snapshot!())).match(/"(?:leading|trailing)":\[\{/g)).toHaveLength(1);
	});
});

describe.each(['object', 'arena'] as const)('an alias envelope and its own content (%s storage)', (nodeStorage) => {
	it('are not $equals, and each is one object along its own route and $equals along another', async () => {
		const engine = await createEngine(typescript, { nodeStorage });
		try {
			const root = engine.parse('type T = A;\n');
			const declaration = root.statements()[0];
			if (declaration === undefined || !engine.is.typeAliasDeclaration(declaration)) throw new Error('expected a type alias');
			const envelope = declaration.value();
			if (!engine.is.typeIdentifier(envelope)) throw new Error('expected a type identifier');
			const content = envelope.content();
			expect(envelope.$equals(content)).toBe(false);
			expect(content.$equals(envelope)).toBe(false);
			expect(declaration.value()).toBe(envelope);
			expect(envelope.content()).toBe(content);
			const queried = [...root.$query().$descendants.ofType(engine.kinds.TypeIdentifier)];
			expect(queried.filter((node) => node.$equals(envelope))).toHaveLength(1);
			expect(queried.some((node) => node.$equals(content))).toBe(false);
		} finally {
			engine.dispose();
		}
	});
});

describe('edits on a flat alias display', () => {
	it.each(['object', 'arena'] as const)('%s: edits the display through its own setters and keeps the id it shows', async (nodeStorage) => {
		const engine = await createEngine(typescript, { nodeStorage });
		try {
			const root = engine.parse('interface A { x: number }\nlet b = 1;\n');
			const declaration = root.statements()[0];
			if (declaration === undefined || !engine.is.interfaceDeclaration(declaration))
				throw new Error('expected an interface declaration');
			const edited = declaration.body().$with.members();
			expect(edited.$type).toBe(engine.kinds.InterfaceBody);
			expect(edited.$render()).toBe('{}');
			const out = declaration.$with.body(edited).$render();
			expect(out).toBe('interface A {}');
			expect(engine.parse(out).$errors).toEqual([]);
			expect(root.$render()).toBe('interface A { x: number }\nlet b = 1;\n');
		} finally {
			engine.dispose();
		}
	});

	it.each(['objects', 'records'] as const)('%s: a built display keeps the sides written on its unit', async (construction) => {
		const engine = await createEngine(typescript, construction === 'objects' ? { nodeStorage: 'object' } : { nodeStorage: 'arena' });
		try {
			const declaration = engine.parse('interface A { x: number }\n').statements()[0];
			if (declaration === undefined || !engine.is.interfaceDeclaration(declaration))
				throw new Error('expected an interface declaration');
			const built = engine.build.interfaceBody.curly({ members: declaration.body().$query().$descendants.ofType(engine.kinds.ObjectTypeContent).at(0) });
			expect(built.$type).toBe(engine.kinds.InterfaceBody);
			writeUnitSides(built, [{ slot: '_opening', item: 0, trailing: [engine.build.commentBlock(' c ')] }]);
			expect(built.$render()).toBe('{ /* c */\n  x: number\n}');
		} finally {
			engine.dispose();
		}
	});
});
