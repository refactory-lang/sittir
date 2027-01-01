import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { coordinateOf } from '@semmetree/common/utils';
import { dataOf } from '../../common/src/handle.ts';
import { isCoordinate } from '../../common/src/read.ts';
import rust from '../src/index.ts';

const rs = await createEngine(rust, { nodeStorage: 'object' });
const rsStrict = await createEngine(rust, { api: 'strict', nodeStorage: 'object' });

const itemsOf = (list: object) => (dataOf(list) as { readonly _item: readonly object[] })._item;

const shallowList = (engine = rs) => {
	const item = engine.parse('fn f(a: u8, b: u16) {}').statements()[0];
	if (item === undefined || !engine.is.functionItem(item)) throw new Error('expected function item');
	const list = item.parameters();
	if (list === undefined) throw new Error('expected parameter list');
	if (itemsOf(list).length !== 2 || itemsOf(list).some(isCoordinate)) throw new Error('expected the items the list read');
	return list;
};

const buildParameters = (list: unknown, strict = true) => {
	const elements = Array.isArray(list) ? Reflect.apply(rsStrict.build.parametersElements, undefined, list) : list;
	const built: unknown = Reflect.apply(strict ? rsStrict.build.parameters : rs.build.parameters, undefined, [
		elements
	]);
	if (typeof built !== 'object' || built === null || Reflect.get(built, '$type') !== rs.kinds.Parameters)
		throw new Error('expected built parameters');
	return built;
};

const elementsOf = (owner: object): object => {
	const list: unknown = Reflect.apply(Reflect.get(owner, 'elements'), owner, []);
	if (typeof list !== 'object' || list === null) throw new Error('expected a list');
	return list;
};

const rendered = (node: object) => String(Reflect.apply(Reflect.get(node, '$render'), node, []));

describe('builders consuming a parsed list and its items', () => {
	it('strict construction reads both items of a position of its own and renders them', () => {
		const built = buildParameters(shallowList());
		expect(Reflect.get(elementsOf(built), 'length')).toBe(2);
		expect(rendered(built)).toBe('(a: u8, b: u16)');
		expect(isCoordinate(Reflect.get(dataOf(built), '_elements'))).toBe(true);
	});

	it('loose construction hydrates the same stored list', () => {
		const built = buildParameters(shallowList(), false);
		expect(Reflect.get(elementsOf(built), 'length')).toBe(2);
		expect(rendered(built)).toBe('(a: u8, b: u16)');
		expect(Reflect.get(elementsOf(built), 0)).toBeDefined();
		expect(Reflect.get(elementsOf(built), 1)).toBeDefined();
	});

	it('still refuses item coordinates that have lost their reading tree', () => {
		const detached = itemsOf(shallowList()).map((item) => ({ ...coordinateOf(item)! }));
		expect(() => rendered(buildParameters(detached))).toThrow('does not hold that tree');
	});

	it('reads the source tree when another engine of the same language builds it', async () => {
		const reader = await createEngine(rust, { nodeStorage: 'object' });
		try {
			const built = buildParameters(shallowList(reader));
			expect(Reflect.get(elementsOf(built), 'length')).toBe(2);
			expect(rendered(built)).toBe('(a: u8, b: u16)');
		} finally {
			reader.dispose();
		}
	});

	it('renders a list whose reading engine is disposed from the tree it holds, and refuses to read it again', async () => {
		const reader = await createEngine(rust, { nodeStorage: 'object' });
		const list = shallowList(reader);
		reader.dispose();
		const built = buildParameters(list);
		expect(rendered(built)).toBe('(a: u8, b: u16)');
		expect(() => elementsOf(built)).toThrow(/names tree \d+, which is no longer live: its engine was disposed/);
	});
});
