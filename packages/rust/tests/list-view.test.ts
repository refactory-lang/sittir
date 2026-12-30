import { describe, expect, it } from 'vitest';
import rust from '../src/index.ts';
import { createEngine } from '@sittir/common';
import { Delimiter } from '@sittir/common/utils';
import { dataOf } from '../../common/src/handle.ts';

const rs = await createEngine(rust);
const objects = await createEngine(rust, { nodeStorage: 'object' });
const { kinds } = rs;

const functionOf = (source: string, engine: typeof rs = rs) => {
	const item = engine.parse(source).statements()[0]!;
	if (!rs.is.functionItem(item)) throw new Error('not a function');
	return item;
};

const parametersOf = (fn: ReturnType<typeof functionOf>) => {
	const owner = fn.$query().$descendants.ofType(kinds.Parameters).at(0);
	if (owner === undefined) throw new Error('no parameters owner');
	return owner;
};

const listOf = (params: ReturnType<typeof parametersOf>) => {
	const list = params.elements();
	if (list === undefined || !rs.is.parametersElements(list)) throw new Error('not an ordinary parameter list');
	return list;
};

const texts = (items: Iterable<number | Parameters<typeof rs.render>[0]>): string[] =>
	[...items].map((item) => (typeof item === 'number' ? String(item) : rs.render(item).toString()));

describe('a parameter branch keeps its ordinary list as a ReadonlyArray of the items', () => {
	it('indexes, counts and maps the items, a bare wrapper reading as its content', () => {
		const params = listOf(parametersOf(functionOf('fn f(#[x] a: i32, b: i32) {}\n')));
		expect(params.length).toBe(2);
		const kindOf = (item: (typeof params)[number] | undefined) => (typeof item === 'object' ? item.$type : item);
		expect(kindOf(params[0])).toBe(kinds.AttributedParameter);
		expect(kindOf(params[1])).toBe(kinds.Parameter);
		expect(params.map((param) => (typeof param === 'number' ? param : param.$type))).toEqual([
			kinds.AttributedParameter,
			kinds.Parameter
		]);
	});

	it('answers every non-mutating array method from the same items', () => {
		const params = listOf(parametersOf(functionOf('fn f(a: i32, b: i32, c: i32) {}\n')));
		const rendered = texts(params);
		expect(texts(params.slice(1))).toEqual(rendered.slice(1));
		expect(texts(params.filter((_, index) => index !== 1))).toEqual([rendered[0], rendered[2]]);
		expect(params.findIndex((param) => typeof param !== 'number' && rs.render(param).toString() === 'b: i32')).toBe(1);
		expect(params.some((param) => typeof param === 'number')).toBe(false);
		expect(texts(params.toReversed())).toEqual([...rendered].reverse());
		expect([...params.keys()]).toEqual([0, 1, 2]);
		expect(params.includes(params[2]!)).toBe(true);
		expect(params.at(-1)).toBe(params[2]);
	});

	it('reads the list node as the same items, and the owner keeps the list options', () => {
		const params = parametersOf(functionOf('fn f(a: i32, b: i32,) {}\n'));
		const list = listOf(params);
		expect(list.$type).toBe(kinds.ParametersElements);
		expect(list).toBe(params.elements());
		expect(texts(list)).toEqual(['a: i32', 'b: i32']);
		expect(params.$render()).toBe('(a: i32, b: i32,)');
		expect(list.delimiter).toBe(Delimiter.Trailing);
	});

	it('arrives with its list node already read, so sizing the view reads nothing more', () => {
		const list = listOf(parametersOf(functionOf('fn f(a: i32, b: i32) {}\n', objects)));
		expect(list).not.toHaveProperty('$parentHandle');
		expect((dataOf(list) as { readonly _item: unknown })._item).toHaveLength(2);
	});

	it('reads an empty parameter branch with no list', () => {
		const params = parametersOf(functionOf('fn f() {}\n'));
		expect(params.elements()).toBeUndefined();
		expect(params.$render()).toBe('()');
	});

	it('writes the view as enumerable members and its items as its own elements', () => {
		const params = parametersOf(functionOf('fn f(a: i32) {}\n'));
		const list = listOf(params);
		const keys = Object.keys(list);
		for (const member of ['length', 'map', 'delimiter', '0']) expect(keys).toContain(member);
		expect(keys).not.toContain('1');
		expect(Object.keys(params)).not.toContain('0');
	});
});

describe('a slot that holds a list takes its builder arguments', () => {
	it('sets the parameters of a function from items, options and items, or the whole node', () => {
		const item = functionOf('fn f(a: i32, b: i32) {}\n');
		const [a, b] = listOf(parametersOf(item));
		expect(item.$with.parameters(rs.build.parameters(rs.build.parametersElements(b!, a!))).$render()).toBe(
			'fn f(b: i32, a: i32) {}'
		);
		expect(
			item.$with
				.parameters(rs.build.parameters(rs.build.parametersElements({ delimiter: Delimiter.Trailing }, a!)))
				.$render()
		).toBe('fn f(a: i32,) {}');
		expect(item.$with.parameters(item.parameters()).$render()).toBe('fn f(a: i32, b: i32) {}');
		expect(item.$with.parameters(rs.build.parameters(rs.build.parametersElements(a!, b!))).$render()).toBe(
			'fn f(a: i32, b: i32) {}'
		);
	});

	it('sets the list slot of the owner itself the same way', () => {
		const params = parametersOf(functionOf('fn f(a: i32, b: i32) {}\n'));
		const [a, b] = listOf(params);
		expect(params.$with.elements(rs.build.parametersElements(b!, a!)).$render()).toBe('(b: i32, a: i32)');
		expect(params.$with.elements().$render()).toBe('()');
	});
});

describe.each([
	['object', objects],
	['arena', rs]
] as const)('one item of a list in %s storage', (_, engine) => {
	const { build, kinds } = engine as any;
	const call = (name: string) => build.callExpression({ function: build.identifier(name), arguments: [] });
	const parsed = (kind: string): any => (engine.parse('fn f() { g(a, [p(1), q(2)]); }') as any).$query().$descendants.ofType(kinds[kind]).at(0);

	it.each([
		['built', () => build.arrayExpressionList(build.arrayExpressionListElements(call('p'), call('q')))],
		['parsed', () => parsed('ArrayExpressionList')]
	])('is one node through its owner and through the list the owner holds: %s', (_, make) => {
		const owner = make();
		const elements = owner.elements();
		expect([owner.length, elements.length]).toEqual([2, 2]);
		for (const at of [0, 1]) expect(elements[at]).toBe(owner[at]);
	});

	it.each([
		['built', () => build.argumentsElements(call('p'), call('q'))],
		['parsed', () => parsed('ArgumentsElements')]
	])('is one node as an item and as the content of the wrapper around it: %s', (_, make) => {
		const list = make();
		const wrappers = list.items();
		expect(wrappers.map(({ $type }: any) => $type)).toEqual([kinds.Argument, kinds.Argument]);
		for (const at of [0, 1]) expect(wrappers[at].expression()).toBe(list[at]);
	});
});

describe.each(['object', 'arena'] as const)('parameter list edits in %s storage', (nodeStorage) => {
	it.each(['built', 'parsed'] as const)(
		'edits a wrapper and reads the current items of a %s function',
		async (origin) => {
			using engine = await createEngine(rust, { nodeStorage });
			const { build, kinds } = engine;
			const parameter = (name: string) => build.parameter({ name, type: 'T' });
			const root =
				origin === 'built'
					? build.sourceFile({
							statements: [
								build.functionItem({
									name: 'f',
									parameters: build.parameters(build.parametersElements(parameter('a'), parameter('b'))),
									body: build.block()
								})
							]
						})
					: engine.parse('fn f(a: T, b: T) {}\n');
			const read = () => {
				const fn = root.statements()[0];
				if (!fn || !engine.is.functionItem(fn)) throw new Error('expected a function');
				const list = fn.parameters();
				if (!list || !('$type' in list) || !engine.is.parametersElements(list))
					throw new Error('expected a parameter list');
				return list;
			};
			const list = read();
			const kindsOf = () => read().map((item) => (typeof item === 'number' ? item : item.$type));
			expect(kindsOf()).toEqual([kinds.Parameter, kinds.Parameter]);
			const attribute = build.attributeItem(build.attribute({ path: build.identifier('test') }));
			const copy = list.$withEdits((draft) => {
				draft[0]!.attributes.push(attribute);
			});
			expect(copy.$render()).toBe('#[test] a: T, b: T');
			expect(kindsOf()).toEqual([kinds.Parameter, kinds.Parameter]);
			list.$update((draft) => {
				expect('items' in draft).toBe(false);
				const [first] = draft;
				expect(first).toBe(draft[0]);
				if (!first || !('name' in first)) throw new Error('expected a named parameter');
				expect(first.$type).toBe(kinds.AttributedParameter);
				expect(first.content.$type).toBe(kinds.Parameter);
				first.attributes.push(attribute);
				first.name = build.identifier('renamed');
				draft.reverse();
			});
			expect(root.$render()).toBe('fn f(b: T, #[test] renamed: T) {}\n');
			expect(kindsOf()).toEqual([kinds.Parameter, kinds.AttributedParameter]);
		}
	);

	it.each(['built', 'parsed'] as const)('keeps a comment on a bare %s parameter visible after editing and reparsing', async (origin) => {
		using engine = await createEngine(rust, { nodeStorage });
		const { build, is } = engine;
		const root = origin === 'parsed'
			? engine.parse('fn f(a: T, b: T) {}')
			: build.sourceFile({
					statements: [build.functionItem({
						name: 'f',
						parameters: build.parameters(build.parametersElements(build.parameter({ name: 'a', type: 'T' }), build.parameter({ name: 'b', type: 'T' }))),
						body: build.block()
					})]
				});
		const parameters = (file: typeof root) => {
			const fn = file.statements()[0];
			if (!fn || !is.functionItem(fn)) throw new Error('expected a function');
			const list = fn.parameters();
			if (!list || !('$type' in list) || !is.parametersElements(list)) throw new Error('expected a parameter list');
			return list;
		};
		const leading = (file: typeof root) => {
			const first = parameters(file)[0];
			if (!first || typeof first === 'number' || !is.parameter(first)) throw new Error('expected a bare parameter');
			return first.$trivia.leading();
		};
		const comment = build.blockComment(' note ');
		parameters(root).$update((draft) => {
			draft[0]!.$trivia.with({ leading: [comment] });
		});
		expect(leading(root)).toMatchObject([{ $type: comment.$type }]);
		const text = root.$render();
		expect(text.trim()).toBe('fn f(/* note */ a: T, b: T) {}');
		expect(leading(engine.parse(text))).toMatchObject([{ $type: comment.$type }]);
	});

	it('reads the new length through an alias after removing a parameter', async () => {
		using engine = await createEngine(rust, { nodeStorage, api: 'strict' });
		const { build } = engine;
		const parameter = (name: string) =>
			build.parameter({ mutable: false, name: build.identifier(name), type: build.identifier('T') });
		const list = build.parametersElements(parameter('a'), parameter('b'));
		const alias = list;
		list.$update((draft) => {
			draft.splice(0, 1);
		});
		expect(alias.length).toBe(1);
		expect(alias[1]).toBeUndefined();
		expect(alias.at(0)).toBe(alias[0]);
		expect([...alias]).toEqual([alias[0]]);
		expect(alias.$render()).toBe('b: T');
	});
});
