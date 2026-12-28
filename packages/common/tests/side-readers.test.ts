import { afterEach, describe, expect, it } from 'vitest';
import python from '../../python/src/index.ts';
import rust from '../../rust/src/index.ts';
import typescript from '../../typescript/src/index.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const SOURCE = 'fn a(x: i32) {} // t\n/* l */ fn b() { /* i */ }\n';

const rustNodes: Readonly<Record<string, (engine: any) => any>> = {
	'a parsed root': (engine) => engine.parse(SOURCE),
	'a parsed node': (engine) => engine.parse(SOURCE).statements()[0],
	'a parsed leaf': (engine) => engine.parse(SOURCE).statements()[0].name(),
	'a parsed list': (engine) => engine.parse(SOURCE).statements()[0].parameters(),
	'a root that is one ERROR': (engine) => engine.parse('fn ('),
	'a changed node': (engine) => engine.parse(SOURCE).statements()[0].$with.name(engine.build.identifier('c')),
	'a node with an inner side': (engine) => engine.parse(SOURCE).statements()[1].body(),
	'a built node': (engine) => engine.build.block()
};

describe.each(['object', 'arena'] as const)('the sides of a node are read, never written, by its readers, in %s storage', (nodeStorage) => {
	let engine: any;
	afterEach(() => engine?.dispose());

	const refuses = (node: any): void => {
		const text = String(engine.render(node));
		for (const side of ['leading', 'trailing', 'inner'] as const) {
			if (node.$trivia[side] === undefined) continue;
			const copy = node.$with === undefined ? '' : `node.$trivia.with({ ${side}: […] }) returns a changed copy, and `;
			const message = `$trivia.${side}() reads the comments of a node and takes none: ${copy}node.$update((draft) => draft.$trivia.with({ ${side}: […] })) changes the node`;
			for (const given of [['/* c */'], [undefined], [[]], ['/* c */', '/* d */']]) expect(() => node.$trivia[side](...given)).toThrow(new TypeError(message));
		}
		expect(String(engine.render(node))).toBe(text);
	};

	it.each(Object.entries(rustNodes))('%s', async (_, make) => {
		engine = await rust.createEngine({ nodeStorage });
		refuses(make(engine));
	});

	it('a wrapper around one node', async () => {
		engine = await typescript.createEngine({ nodeStorage });
		const [statement] = engine.parse('f(x);\n').statements();
		refuses(statement);
		refuses(statement.expression());
	});

});

describe.each(['object', 'arena'] as const)('a Python line continuation given back to its node stands there once, in %s storage', (nodeStorage) => {
	let engine: any;
	afterEach(() => engine?.dispose());

	const SOURCE = 'total = a + \\\nb\n';
	const partOf = async (source: string, kind: string): Promise<{ root: any; node: any }> => {
		engine = await python.createEngine({ nodeStorage });
		const root = engine.parse(source);
		return { root, node: root.$query().$descendants.ofType(engine.kinds[kind]).at(-1) };
	};
	const continued = (node: any): number => node.$trivia.leading().filter((entry: any) => entry.$type === engine.kinds.LineContinuationNewline).length;

	it('by `$trivia.with`, on a copy of a node', async () => {
		const { root, node } = await partOf('total = a + \\\nf(b)\n', 'Call');
		const given = node.$trivia.with({ leading: node.$trivia.leading() });
		expect([continued(node), continued(given)]).toEqual([1, 1]);
		expect(String(engine.render(given)).split('\\')).toHaveLength(2);
		expect(String(engine.render(root))).toBe('total = a + \\\nf(b)\n');
	});

	it('by a draft, on a leaf', async () => {
		const { root, node } = await partOf(SOURCE, 'Identifier');
		node.$update((draft: any) => draft.$trivia.with({ leading: [...draft.$trivia.leading()] }));
		for (let print = 0; print < 2; print++) expect(String(engine.render(root))).toBe(SOURCE);
	});
});

it('a file whose comment is given back with a new one beside it is let go whole when it is released', async () => {
	const engine: any = await typescript.createEngine();
	try {
		const source = `// one\nlet a = 1;\n${'let b = 2;\n'.repeat(3000)}`;
		const after: number[] = [];
		for (let n = 0; n < 4; n++) {
			const root = engine.parse(source);
			root.statements()[0].$update((draft: any) => draft.$trivia.with({ leading: [...draft.$trivia.leading(), engine.build.comment(' two')] }));
			expect(String(engine.render(root))).toContain('// one\n// two\nlet a = 1;');
			engine.release(root);
			expect(engine.diagnostics.arenaMemory().live).toBe(0);
			after.push(engine.diagnostics.arenaMemory().chunks);
		}
		expect(after).toEqual(after.map(() => after[0]));
	} finally {
		engine.dispose();
	}
});
