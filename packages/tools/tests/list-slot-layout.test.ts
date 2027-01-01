import { describe, expect, it } from 'vitest';
import { sharedEngine } from '@semmetree/common/testing';
import { createEngine } from '@semmetree/common';
import rust from '../../rust/src/index.ts';
import typescript from '../../typescript/src/index.ts';

const rs = await sharedEngine(() => createEngine(rust));
const ts = await sharedEngine(() => createEngine(typescript));

/** The array a rust `let` statement binds, in the source's statement `at`. */
function rustArray(source: string, at = 0) {
	const item = rs.parse(source).statements()[at];
	if (item === undefined || !rs.is.letDeclaration(item)) throw new Error('expected a let declaration');
	const value = item.value();
	if (value === undefined || !rs.is.arrayExpressionList(value)) throw new Error('expected an array');
	return value;
}

/** The items of a rust array. */
function elementsOf(array: ReturnType<typeof rustArray>) {
	return array.elements() ?? [];
}

/** The object type a typescript type alias names, in the source's statement `at`. */
function objectType(source: string, at = 0) {
	const statement = ts.parse(source).statements()[at];
	if (statement === undefined || typeof statement === 'number' || !ts.is.typeAliasDeclaration(statement)) throw new Error('expected a type alias');
	const value = statement.value();
	if (!ts.is.objectType(value)) throw new Error('expected an object type');
	return value;
}

/** The members of a typescript object type. */
function membersOf(type: ReturnType<typeof objectType>) {
	return type.members() ?? [];
}

/** The item at `index`, which the test's source holds. */
function at<T>(items: readonly T[], index: number): T {
	const item = items[index];
	if (item === undefined) throw new Error(`expected an item at ${index}`);
	return item;
}

const nine = () => rs.build.integerLiteral('9');

describe("a list snapshots in the options' class, whatever its source spells, and an item put in it leaves the other gaps as they are", () => {
	it.each([
		['let a = [1,2,3];\n', '[1, 2, 3]', '[1,2, 9,3]'],
		['let a = [1, 2, 3];\n', '[1, 2, 3]', '[1, 2, 9, 3]'],
		['let a = [1,\n    2,\n    3];\n', '[1, 2, 3]', '[1,\n    2, 9,\n    3]'],
		['let a = [1\n    , 2\n    , 3];\n', '[1, 2, 3]', '[1\n    , 2, 9\n    , 3]'],
		['let a = [\n    1,\n    2,\n    3,\n];\n', '[1, 2, 3,]', '[\n    1,\n    2, 9,\n    3,\n]'],
		['let a = [1, 2, 3,\n    4];\n', '[1, 2, 3, 4]', '[1, 2, 9, 3,\n    4]']
	])('rust %j snapshots in the options\' class, and an item inserted after its second takes it for the gap before it', (source, snapshot, inserted) => {
		const array = rustArray(source);
		const items = elementsOf(array);
		expect(rs.render(array.$snapshot()).toString()).toBe(snapshot);
		expect(array.$with.elements([at(items, 0), at(items, 1), nine(), ...items.slice(2)]).$render()).toBe(inserted);
	});

	it("gives an item moved into another list the options' class before it", () => {
		const one = rustArray('let a = [1,2,3];\nlet b = [\n    4,\n    5,\n];\n');
		const other = rustArray('let a = [1,2,3];\nlet b = [\n    4,\n    5,\n];\n', 1);
		const [four, five] = [at(elementsOf(other), 0), at(elementsOf(other), 1)];
		const two = at(elementsOf(one), 1);
		expect(other.$with.elements(four, two, five).$render()).toBe('[\n    4, 2,\n    5,\n]');
		expect(one.$with.elements(...elementsOf(one), five).$render()).toBe('[1,2,3, 5]');
	});
});

describe("a list slot's separator is the one most of its gaps use", () => {
	const z = () => at(membersOf(objectType('type U = { z: string };\n')), 0);

	it.each([
		['type T = { a: string, b: number };\n', '{\n  a: string,\n  b: number\n}', '{\n  a: string,\n  z: string,\n  b: number\n}'],
		['type T = { a: string; b: number };\n', '{\n  a: string;\n  b: number\n}', '{\n  a: string;\n  z: string;\n  b: number\n}']
	])('typescript %j snapshots with its separator in the options\' layout, and an inserted member takes its separator', (source, snapshot, inserted) => {
		const type = objectType(source);
		const members = membersOf(type);
		const [a, rest] = [at(members, 0), members.slice(1)];
		expect(ts.render(type.$snapshot()).toString()).toBe(snapshot);
		expect(type.$with.members(a, z(), ...rest).$render()).toBe(inserted);
	});

	it('writes its separator in an outlier gap too', () => {
		const type = objectType('type T = { a: string, b: number; c: boolean, d: null };\n');
		const members = membersOf(type);
		const [a, rest] = [at(members, 0), members.slice(1)];
		expect(ts.render(type.$snapshot()).toString()).toBe('{\n  a: string,\n  b: number,\n  c: boolean,\n  d: null\n}');
		expect(type.$with.members(a, z(), ...rest).$render()).toBe('{\n  a: string,\n  z: string,\n  b: number,\n  c: boolean,\n  d: null\n}');
	});
});

describe.each(['object', 'arena'] as const)('a rebuilt list writes its own separator (%s storage)', (nodeStorage) => {
	it('in every gap once it is laid out anew, wherever an item from an outlier gap moves', async () => {
		using engine = await createEngine(typescript, { nodeStorage });
		const statement = engine.parse('type T = { a: string, b: number; c: boolean, d: null };\n').statements()[0] as any;
		const type = statement.value();
		const [a, b, c, d] = type.members();
		const e = engine.build.propertySignature({ name: 'e' });
		expect(type.$with.members(a, c, b, d).$render()).toBe('{ a: string, c: boolean; b: number, d: null }');
		expect(type.$with.members(a, c, b, d, e).$render()).toBe('{\n  a: string,\n  c: boolean,\n  b: number,\n  d: null,\n  e\n}');
	});

	it("leaves a list's trailing separator to the list when its last item moves first", async () => {
		using engine = await createEngine(rust, { nodeStorage });
		const item = engine.parse('let a = [1, 2, 3,];\n').statements()[0] as any;
		const array = item.value();
		const [one, two, three] = array.elements();
		expect(array.$with.elements(three, one, two).$render()).toBe('[3, 1, 2,]');
	});
});
