import v8 from 'node:v8';
import { describe, expect, it } from 'vitest';
import { sharedEngine } from '@sittir/common/testing';
import { createEngine } from '@sittir/common';
import { coordinateOf, isStorageKey, PLAIN_KINDS, toNodeData, treeTokenOf } from '@sittir/common/utils';
import rust from '../../rust/src/index.ts';
import typescript from '../../typescript/src/index.ts';
import python from '../../python/src/index.ts';
import { loadSlotAccessorOf, walkWrappedTree } from '../src/validate/common.ts';

// Fast and slow properties are V8's: no other engine has the distinction.
const onV8 = process.versions.bun === undefined;
if (onV8) v8.setFlagsFromString('--allow-natives-syntax');
const hasFastProperties = (onV8 ? new Function('o', 'return %HasFastProperties(o)') : undefined) as (o: object) => boolean;
const COUNT = 1000;
const fastCount = (make: () => object): number => Array.from({ length: COUNT }, make).filter(hasFastProperties).length;

const rs = await sharedEngine(() => createEngine(rust));
const ts = await sharedEngine(() => createEngine(typescript));
const py = await sharedEngine(() => createEngine(python));
const objects = {
	rs: await sharedEngine(() => createEngine(rust, { nodeStorage: 'object' })),
	ts: await sharedEngine(() => createEngine(typescript, { nodeStorage: 'object' })),
	py: await sharedEngine(() => createEngine(python, { nodeStorage: 'object' }))
};
const { identifier: buildIdentifier } = await (await rust.load()).namespaces.default();
const rustSlots = await loadSlotAccessorOf('rust');

const parsedMatchBlock = (rs: typeof objects.rs) => {
	const item = rs.parse('fn f() { match x { 1 => 1, _ => 2 } }\n').statements()[0]!;
	if (!rs.is.functionItem(item)) throw new Error('not a function');
	const block = item.$query().$descendants.ofType(rs.kinds.MatchBlock).at(0);
	if (block === undefined) throw new Error('no match block');
	return block;
};
const classesOf = ({ rs, ts, py }: typeof objects): Record<string, () => object> => {
	const arms = parsedMatchBlock(rs).matchBlockArms();
	return {
		'rust text leaf': () => rs.build.identifier('x'),
		'rust plain kind': () =>
			rs.build.binaryExpression({ left: rs.build.identifier('a'), operator: '+', right: rs.build.identifier('b') }),
		'rust group seat, group present': () => rs.build.matchBlock(arms),
		'rust group seat, group absent': () => rs.build.matchBlock(),
		'rust list owner': () =>
			rs.build.arguments(rs.build.identifier('a'), rs.build.identifier('b'), rs.build.identifier('c')),
		'typescript text leaf': () => ts.build.identifier('x'),
		'typescript plain kind': () =>
			ts.build.binaryExpression({ left: ts.build.identifier('a'), operator: '+', right: ts.build.identifier('b') }),
		'typescript group seat': () => ts.build.catchClause({ body: ts.build.statementBlock() }),
		'python text leaf': () => py.build.identifier('x'),
		'python group seat': () => py.build.slice({})
	};
};
const classes = { record: classesOf({ rs, ts, py }), object: classesOf(objects) };

const NODE_METADATA = new Set([
	'$type',
	'$text',
	'$other',
	'$span',
	'$treeHandle',
	'$end',
	'$_trivia',
	'$slotOrder'
]);

const offenders = (value: unknown, path = '$'): string[] => {
	if (typeof value === 'function') return [`${path} is a function`];
	if (Array.isArray(value)) return value.flatMap((entry, index) => offenders(entry, `${path}[${index}]`));
	if (value === null || typeof value !== 'object') return [];
	const isNode = ['number', 'string'].includes(typeof (value as { $type?: unknown }).$type);
	return Object.entries(value).flatMap(([key, entry]) => {
		const stray =
			!isNode || isStorageKey(key) || NODE_METADATA.has(key)
				? []
				: [`${path}.${key} is neither storage nor $ metadata`];
		return [...stray, ...offenders(entry, `${path}.${key}`)];
	});
};

const RUST_SOURCE = 'fn f(a: i32) { let x = g(a, a + 1); match x { 1 => 1, _ => 2 } }\n';
const parsedRoots = ({ rs, ts, py }: typeof objects): Record<string, { readonly root: () => object; readonly source: string }> => ({
	'rust parsed, shallow': { root: () => rs.parse(RUST_SOURCE), source: RUST_SOURCE },
	'rust parsed, deep': { root: () => rs.parse(RUST_SOURCE, { depth: Infinity }), source: RUST_SOURCE },
	'typescript parsed': { root: () => ts.parse('const x = f(a, b);\n'), source: 'const x = f(a, b);\n' },
	'python parsed': { root: () => py.parse('x = f(a, b)\n'), source: 'x = f(a, b)\n' }
});

describe('what a node sends across the boundary carries no member', () => {
	const parsed = Object.fromEntries(Object.entries(parsedRoots(objects)).map(([label, { root }]) => [label, root]));
	for (const [label, make] of Object.entries({ ...classes.object, ...parsed })) {
		it(label, () => {
			expect(offenders(toNodeData(make() as never, PLAIN_KINDS))).toEqual([]);
		});
	}
});

describe('an arena parsed root crosses as its name alone, which its render reads its record by', () => {
	const renders: Record<string, (node: never) => unknown> = { rust: (node) => rs.render(node), typescript: (node) => ts.render(node), python: (node) => py.render(node) };
	for (const [label, { root, source }] of Object.entries(parsedRoots({ rs, ts, py }))) {
		it(label, () => {
			const node = root();
			expect(coordinateOf(node)).toHaveProperty('$node');
			expect(String(renders[label.split(' ')[0]!]!(node as never))).toBe(source);
		});
	}
});

describe('a wrapped node holds its tree token', () => {
	const source = 'fn f(a: i32) { let x = g(a, a + 1); match x { 1 => 1, _ => 2 } }\n';
	it('on every node of a parse', () => {
		const nodes = typedNodesOf(rs.parse(source));
		expect(nodes.length).toBeGreaterThan(10);
		expect(nodes.filter((node) => treeTokenOf(node) === undefined)).toEqual([]);
	});
});

describe.skipIf(!onV8).each(Object.entries(classes))('a built node keeps fast properties under %s construction', (_, built) => {
	for (const [label, make] of Object.entries(built)) {
		const run = () => expect(fastCount(make)).toBe(COUNT);
		it(label, run);
	}
});

describe('a built node without an engine', () => {
	it('has no engine and refuses to render', () => {
		const node = buildIdentifier('x');
		expect(() => node.$render()).toThrow('node has no engine');
		expect(() => node.toString()).toThrow('node has no engine');
		expect('$trivia' in node).toBe(false);
		expect((node as unknown as { $engine(): unknown }).$engine()).toBeUndefined();
	});
});

describe.skipIf(!onV8)('a built node without an engine, or with trivia, keeps fast properties', () => {
	it('has no engine, as one shape', () => {
		expect(fastCount(() => buildIdentifier('x'))).toBe(COUNT);
	});

	it('a placed leaf that gets trivia attached stays fast', () => {
		const comment = rs.build.comment(' c');
		expect(
			fastCount(() => {
				const fn = rs.build.functionItem({ name: rs.build.identifier('x'), parameters: rs.build.parameters(), body: rs.build.block() });
				fn.name().$update((draft) => {
					draft.$trivia.with({ leading: [comment] });
				});
				return fn.name();
			})
		).toBe(COUNT);
	});
});

const typedNodesOf = (root: unknown): object[] => {
	const nodes = new Set<object>();
	walkWrappedTree(root, rustSlots, (node) => nodes.add(node));
	return [...nodes];
};

describe.skipIf(!onV8)('a parsed plain kind keeps fast properties', () => {
	it('binary expressions, let declarations and function items read from source', () => {
		const nodes = typedNodesOf(rs.parse('fn f() { let x = a + b * c; }\nfn g() { 1 + 2 }\n', { depth: Infinity }));
		const plain = nodes.filter((node) =>
			[rs.kinds.BinaryExpression, rs.kinds.LetDeclaration, rs.kinds.FunctionItem].includes(
				(node as { $type: number }).$type
			)
		);
		expect(plain.length).toBeGreaterThanOrEqual(4);
		expect(plain.filter((node) => !hasFastProperties(node))).toEqual([]);
	});
});

describe.skipIf(!onV8)('a parsed node keeps fast properties', () => {
	const source = 'fn f(a: i32) { let x = g(a, a + 1); match x { 1 => 1, _ => 2 } }\n';
	for (const deep of [false, true]) {
		it(deep ? 'deep parse' : 'shallow parse', () => {
			const nodes = typedNodesOf(rs.parse(source, deep ? { depth: Infinity } : undefined));
			expect(nodes.length).toBeGreaterThan(10);
			expect(nodes.filter((node) => !hasFastProperties(node))).toEqual([]);
		});
	}
});
