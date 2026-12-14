import { describe, expect, test } from 'vitest';
import { namedKinds } from '../src/profile/paired-inputs.ts';

const NAMES = new Map([
	[2, 'identifier'],
	[7, 'comment'],
	[9, ','],
	[12, '_space'],
	[20, 'block']
]);

const renumbered = new Map([...NAMES].map(([id, name]) => [id + 2, name]));

const input = (id: (of: number) => number, text = 'a') => ({
	$type: id(20),
	_statements: [{ $type: id(2), $text: text }],
	_operator: id(9),
	_elements: [id(9), id(2)],
	$_layout: {
		units: [{ slot: '_statements', item: 2, leading: [id(12)], trailing: [id(7)] }],
		slots: [{ slot: '_statements', separator: id(9) }]
	}
});

describe('namedKinds', () => {
	test('two grammars that number the same kinds apart name the same input', () => {
		expect(
			namedKinds(
				input((of) => of + 2),
				renumbered
			)
		).toEqual(
			namedKinds(
				input((of) => of),
				NAMES
			)
		);
	});

	test('names every place an input holds a kind id, and no index', () => {
		expect(
			namedKinds(
				input((of) => of),
				NAMES
			)
		).toEqual({
			$type: 'block',
			_statements: [{ $type: 'identifier', $text: 'a' }],
			_operator: ',',
			_elements: [',', 'identifier'],
			$_layout: {
				units: [{ slot: '_statements', item: 2, leading: ['_space'], trailing: ['comment'] }],
				slots: [{ slot: '_statements', separator: ',' }]
			}
		});
	});

	test('a kind of another name, and a changed text, stay different', () => {
		const named = namedKinds(
			input((of) => of),
			NAMES
		);
		expect(
			namedKinds(
				input((of) => of),
				new Map([...NAMES, [2, 'shorthand_identifier']])
			)
		).not.toEqual(named);
		expect(
			namedKinds(
				input((of) => of, 'b'),
				NAMES
			)
		).not.toEqual(named);
	});

	test('a number no kind has stays as it is', () => {
		expect(namedKinds({ $type: 999 }, NAMES)).toEqual({ $type: 999 });
	});
});
