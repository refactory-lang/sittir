import { describe, expect, it } from 'vitest';
import { leafTextDiff, leafTextsOf } from '../leaf-text.ts';

const accessorOf = () => ({ slots: [], accessors: {} }) as never;
const name = (id: number) => `kind${id}`;
const leaf = (text: string, type = 2) => ({ $type: type, $text: text });
const tree = (...children: unknown[]) => ({ $type: 1, _items: children });

describe('leaf texts of a tree', () => {
	it('counts each leaf under its kind', () => {
		const texts = leafTextsOf(tree(leaf('a'), leaf('a'), leaf('b', 3)), accessorOf, name);
		expect(Object.fromEntries(texts)).toEqual({ 'kind2\0a': 2, 'kind3\0b': 1 });
	});

	it('agrees for the same leaves in another order', () => {
		const read = leafTextsOf(tree(leaf('a'), leaf('b')), accessorOf, name);
		const built = leafTextsOf(tree(leaf('b'), leaf('a')), accessorOf, name);
		expect(leafTextDiff(read, built)).toBeNull();
	});

	it('names the kind and text a rebuild lost', () => {
		const read = leafTextsOf(tree(leaf('std'), leaf('Result')), accessorOf, name);
		const built = leafTextsOf(tree(leaf('std')), accessorOf, name);
		expect(leafTextDiff(read, built)).toBe('leaf text of kind2: read ["Result"], rebuilt []');
	});

	it('names text a rebuild added', () => {
		const read = leafTextsOf(tree(leaf('a')), accessorOf, name);
		const built = leafTextsOf(tree(leaf('a'), leaf('a')), accessorOf, name);
		expect(leafTextDiff(read, built)).toBe('leaf text of kind2: read [], rebuilt ["a"]');
	});
});
