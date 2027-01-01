import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import rust from '../src/index.ts';

const STORAGES = ['arena', 'object'] as const;
const engines = await Promise.all(
	STORAGES.map(async (nodeStorage) => ({
		nodeStorage,
		loose: await sharedEngine(() => createEngine(rust, { nodeStorage })),
		strict: await sharedEngine(() => createEngine(rust, { nodeStorage, api: 'strict' }))
	}))
);

describe.each(engines)('an empty list in $nodeStorage storage', ({ loose, strict }) => {
	it('reads as [] where the source leaves its brackets out', () => {
		const [struct, fn] = loose.parse('struct S;\nfn f() {}\n').statements();
		if (struct === undefined || fn === undefined || !loose.is.functionItem(fn)) throw new Error('not the two items');
		expect(fn.typeParameters()).toEqual([]);
		expect((struct as unknown as { typeParameters(): unknown }).typeParameters()).toEqual([]);
	});

	it('leaves the brackets out of what is built', () => {
		const built = loose.build.functionItem({ name: 'f', typeParameters: [], parameters: [], body: loose.build.block() });
		expect(built.typeParameters()).toEqual([]);
		expect(built.$render()).toBe('fn f() {}');
	});

	it('is what a condition counts as no items, whether the brackets are left out or were set to []', () => {
		const file = loose.parse('fn f() {}\nfn g<T>() {}\nfn h<T, U>(a: u8) {}\n');
		const functions = file.$query().$descendants.ofType(loose.kinds.FunctionItem);
		const namesWhere = (count: number) => [...functions.where((c) => c.typeParameters.count().eq(count))].map((fn) => fn.name().$text());
		const namesReading = (count: number) => [...functions].filter((fn) => fn.typeParameters().length === count).map((fn) => fn.name().$text());
		expect([0, 1, 2, 3].map(namesWhere)).toEqual([['f'], ['g'], ['h'], []]);
		expect([0, 1, 2, 3].map(namesReading)).toEqual([0, 1, 2, 3].map(namesWhere));

		const [, generic] = file.statements();
		if (generic === undefined || !loose.is.functionItem(generic)) throw new Error('no function');
		const cleared = generic.$with.typeParameters([]);
		const again = loose.parse(cleared.$render()).$query().$descendants.ofType(loose.kinds.FunctionItem);
		expect(cleared.typeParameters()).toEqual([]);
		expect([...again.where((c) => c.typeParameters.count().eq(0))]).toHaveLength(1);
	});

	it('builds a match block again from the arms it reads, none or some', () => {
		const none = strict.build.matchBlock([]);
		expect(none.matchBlockArms()).toEqual([]);
		expect(strict.build.matchBlock(none.matchBlockArms()).$render()).toBe(none.$render());
		const [block] = strict.parse('fn f() { match x { a => 1, b => 2 } }\n').$query().$descendants.ofType(strict.kinds.MatchBlock);
		if (block === undefined) throw new Error('no match block');
		expect(block.matchBlockArms()).toHaveLength(2);
		expect(strict.build.matchBlock(block.matchBlockArms()).matchBlockArms()).toHaveLength(2);
	});
});
