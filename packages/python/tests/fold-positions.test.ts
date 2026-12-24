import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { sharedEngine } from '@sittir/common/testing';
import python from '../src/index.ts';
import type * as T from '../src/types.ts';

const open = (nodeStorage: 'object' | 'arena') => createEngine(python, { nodeStorage, verifyStructure: 'runtime' });
type Engine = Awaited<ReturnType<typeof open>>;

const places = <P extends string>(put: Record<P, (value: never) => unknown>): Record<P, (value: unknown) => unknown> => put as never;

const FOLDS = {
	rest: {
		given: ({ build: ir, kinds: { SpreadPattern, Underscore } }: Engine) => ({
			'*a': () => ir.spreadPattern('a'),
			'*_': () => ir.spreadPattern('_'),
			'*_ by kind id': () => ir.spreadPattern(Underscore),
			'* over an identifier named _': () => ir.spreadPattern(ir.identifier('_')),
			'*_ as a config of its own kind': () => ir.spreadPattern({ $type: SpreadPattern, pattern: '_' })
		}),
		places: ({ build: ir }: Engine) =>
			places({
				parameter: (value) => ir.typedParameter({ name: value, type: 'int' }),
				caseItem: (value) => ir.caseListPattern({ elements: value }),
				targetItem: (value) => ir.listPattern({ elements: value })
			})
	},
	tuple: {
		given: ({ build: ir, kinds: { SpreadPattern } }: Engine) => ({
			'a, *b': () => ir.bareTuplePattern('a', ir.spreadPattern('b')),
			'a, *b, the rest a config': () => ir.bareTuplePattern('a', { $type: SpreadPattern, pattern: 'b' }),
			'a, *_': () => ir.bareTuplePattern('a', ir.spreadPattern('_')),
			'a, *_, the rest a config': () => ir.bareTuplePattern('a', { $type: SpreadPattern, pattern: '_' }),
			'a, *_ in an array': () => ir.bareTuplePattern(['a', ir.spreadPattern('_')]),
			'two case patterns': () => ir.bareTuplePattern(ir.casePattern(ir.simplePattern(5)), ir.casePattern(ir.simplePattern(6))),
			'a case pattern, *b': () => ir.bareTuplePattern(ir.casePattern(ir.simplePattern(5)), ir.spreadPattern('b')),
			'a case pattern, *_': () => ir.bareTuplePattern(ir.casePattern(ir.simplePattern(5)), ir.spreadPattern('_'))
		}),
		places: ({ build: ir }: Engine) =>
			places({
				target: (value) => ir.forInClause({ target: value, iterables: 'x' }),
				casePattern: (value) => ir.caseClause({ pattern: value, body: ir.suiteEmpty() as never })
			})
	}
};

interface Places {
	rest: { parameter: T.TypedParameter.LooseConfig['name']; caseItem: T.CaseListPattern.LooseConfig['elements']; targetItem: T.ListPattern.LooseConfig['elements'] };
	tuple: { target: T.ForInClause.LooseConfig['target']; casePattern: T.CaseClause.LooseConfig['pattern'] };
}
type Given<F extends keyof typeof FOLDS> = ReturnType<(typeof FOLDS)[F]['given']>;
type Built<Make> = Make extends () => infer Node ? Node : never;
type Grids = { readonly [F in keyof typeof FOLDS]: { readonly [G in keyof Given<F>]: { readonly [P in keyof Places[F]]: [Built<Given<F>[G]>] extends [Places[F][P]] ? true : false } } };

const GRIDS: Grids = {
	rest: {
		'*a': { parameter: true, caseItem: true, targetItem: true },
		'*_': { parameter: false, caseItem: true, targetItem: false },
		'*_ by kind id': { parameter: false, caseItem: true, targetItem: false },
		'* over an identifier named _': { parameter: true, caseItem: true, targetItem: true },
		'*_ as a config of its own kind': { parameter: false, caseItem: true, targetItem: false }
	},
	tuple: {
		'a, *b': { target: true, casePattern: false },
		'a, *b, the rest a config': { target: true, casePattern: false },
		'a, *_': { target: false, casePattern: false },
		'a, *_, the rest a config': { target: false, casePattern: false },
		'a, *_ in an array': { target: false, casePattern: false },
		'two case patterns': { target: false, casePattern: true },
		'a case pattern, *b': { target: false, casePattern: true },
		'a case pattern, *_': { target: false, casePattern: true }
	}
};

const engines = await Promise.all((['object', 'arena'] as const).map(async (nodeStorage) => ({ nodeStorage, engine: await sharedEngine(() => open(nodeStorage)) })));

describe.each(engines)('a node of a fold fits a place in the types exactly where it fits when it is built ($nodeStorage storage)', ({ engine }) => {
	const fits = (make: () => unknown, place: (value: unknown) => unknown): boolean => {
		try {
			place(make());
			return true;
		} catch (error) {
			expect(String(error)).toMatch(/: holds .+, which this \w+ is not: its /);
			return false;
		}
	};

	describe.each(Object.keys(FOLDS) as (keyof typeof FOLDS)[])('%s', (fold) => {
		const put = Object.entries(FOLDS[fold].places(engine));
		it.each(Object.entries(FOLDS[fold].given(engine)))('%s', (name, make) => {
			const built = Object.fromEntries(put.map(([place, placed]) => [place, fits(make, placed)]));
			expect(built).toEqual((GRIDS[fold] as Record<string, unknown>)[name]);
		});
	});
});

describe.each(engines)('a rest is no expression and no case pattern of its own ($nodeStorage storage)', ({ engine: { build: ir } }) => {
	it('is refused as a condition', () => {
		// @ts-expect-error a rest is no expression
		expect(() => ir.assertStatement({ condition: ir.spreadPattern('a') })).toThrow(/AssertStatement\.condition: .*takes a built Expression, not a node of kind/);
	});
	it('is refused as the whole pattern of a case', () => {
		// @ts-expect-error a rest is no case pattern
		expect(() => ir.caseClause({ pattern: ir.spreadPattern('a'), body: ir.suiteEmpty() as never })).toThrow(/CaseClause\.pattern: .*takes a built CasePattern/);
	});
});

const calls = ({ build: ir, kinds }: Engine, names: T.Identifier.Bound[]) => ({
	'names, a word': () => ir.bareTuplePattern(...names, 'a'),
	'names, a list pattern': () => ir.bareTuplePattern(...names, ir.listPattern('a')),
	'an array of names and a word': () => ir.bareTuplePattern([...names, 'a']),
	'a word, names, a config': () => ir.bareTuplePattern('a', ...names, { $type: kinds.Attribute, object: 'x', property: 'y' }),
	// @ts-expect-error the array may be empty, and the tuple needs an item
	'an array of names': () => ir.bareTuplePattern(names),
	// @ts-expect-error after a name the array is an item, and no item takes one
	'names, an empty array': () => ir.bareTuplePattern(...names, []),
	// @ts-expect-error before a name the array is an item too
	'an empty array, names': () => ir.bareTuplePattern([], ...names),
	// @ts-expect-error after a name the object is an item, and an item's config needs its kind
	'names, no options': () => ir.bareTuplePattern(...names, {})
});
type Calls = ReturnType<typeof calls>;

const HAS_AN_ITEM: { readonly [C in keyof Calls]: [ReturnType<Calls[C]>] extends [T.BareTuplePattern.Bound] ? true : false } = {
	'names, a word': true,
	'names, a list pattern': true,
	'an array of names and a word': true,
	'a word, names, a config': true,
	'an array of names': false,
	'names, an empty array': false,
	'an empty array, names': false,
	'names, no options': false
};

describe.each(engines)('a tuple built with no names has an item exactly where the types say so ($nodeStorage storage)', ({ engine }) => {
	it.each(Object.entries(calls(engine, [])))('%s', (name, make) => {
		if (HAS_AN_ITEM[name as keyof Calls]) expect(make().elements().length).toBeGreaterThan(0);
		else expect(make).toThrow(/requires at least one element/);
	});
});
