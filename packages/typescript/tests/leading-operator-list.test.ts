import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import { Delimiter } from '@semmetree/common/utils';
import typescript from '../src/index.ts';

interface TypeList {
	readonly delimiter?: Delimiter;
	types(): readonly unknown[];
	$render(): string;
	readonly $with: { types(...types: readonly unknown[]): TypeList; delimiter(delimiter: Delimiter): TypeList };
}
type BuildList = (...input: readonly unknown[]) => TypeList;

describe.each(['object', 'arena'] as const)('a union or an intersection type in %s storage', async (nodeStorage) => {
	const engine = await sharedEngine(() => createEngine(typescript, { nodeStorage }));
	const { build } = engine;
	const named = (name: string) => build.identifier(name);
	const readList = (source: string, kind: 'OrTypeExpression' | 'AndTypeExpression'): TypeList => {
		const [list] = engine.parse(source).$query().$descendants.ofType(engine.kinds[kind]) as unknown as Iterable<TypeList>;
		return list!;
	};
	const forms = [
		['orTypeExpression', 'OrTypeExpression', '|', build.orTypeExpression as unknown as BuildList],
		['andTypeExpression', 'AndTypeExpression', '&', build.andTypeExpression as unknown as BuildList]
	] as const;

	it.each(forms)('%s writes no leading operator before two members or more, unless asked', (_name, _kind, operator, buildList) => {
		const built = buildList('A', 'B');
		expect(built.delimiter).toBeUndefined();
		expect(built.$render()).toBe(`A ${operator} B`);
		expect(buildList({ delimiter: Delimiter.Leading }, 'A', 'B').$render()).toBe(`${operator} A ${operator} B`);
		expect(built.$with.delimiter(Delimiter.Leading).$render()).toBe(`${operator} A ${operator} B`);
		expect(built.$with.delimiter(Delimiter.Leading).$with.delimiter(Delimiter.None).$render()).toBe(`A ${operator} B`);
	});

	it.each(forms)('%s always writes the leading operator before one member', (_name, _kind, operator, buildList) => {
		const refusal = 'one element always spells its leading separator, so its delimiter is never None';
		expect(buildList('A').$render()).toBe(`${operator} A`);
		expect(() => buildList({ delimiter: Delimiter.None }, 'A')).toThrow(refusal);
		expect(() => buildList('A').$with.delimiter(Delimiter.None)).toThrow(refusal);
		const edited = buildList({ delimiter: Delimiter.None }, 'A', 'B').$with.types(named('A'));
		expect(edited.delimiter).toBeUndefined();
		expect(edited.$render()).toBe(`${operator} A`);
	});

	it.each(forms)('%s reads whether the source leads with the operator, and an edit keeps it', (_name, kind, operator) => {
		const led = readList(`type T = ${operator} A ${operator} B;\n`, kind);
		expect(led.delimiter).toBe(Delimiter.Leading);
		expect(led.types()).toHaveLength(2);
		expect(led.$with.types(named('A'), named('C'), named('D')).$render()).toBe(`${operator} A ${operator} C ${operator} D`);
		const bare = readList(`type T = A ${operator} B;\n`, kind);
		expect(bare.delimiter).not.toBe(Delimiter.Leading);
		expect(bare.$with.types(named('A'), named('C'), named('D')).$render()).toBe(`A ${operator} C ${operator} D`);
	});

	it.each(forms)('%s read from source refuses no leading operator on one member, and drops it when an edit leaves one', (_name, kind, operator) => {
		const refusal = 'one element always spells its leading separator, so its delimiter is never None';
		const lone = readList(`type T = ${operator} A;\n`, kind);
		expect(() => lone.$with.delimiter(Delimiter.None)).toThrow(refusal);
		expect(lone.$with.types(named('A'), named('B')).$render()).toBe(`${operator} A ${operator} B`);
		const edited = readList(`type T = A ${operator} B;\n`, kind).$with.delimiter(Delimiter.None).$with.types(named('C'));
		expect(edited.delimiter).toBeUndefined();
		expect(edited.$render()).toBe(`${operator} C`);
	});

	it.each(forms)('%s keeps its comments and blank lines ahead of the operator when it is edited', (_name, kind, operator) => {
		const list = readList(`type T =\n\t${operator} A\n\n\t// c\n\t${operator} B // d\n\n\t${operator} C;\n`, kind);
		const edited = list.$with.types(...list.types(), named('D')).$render();
		expect(edited).toBe(`${operator} A\n\n// c\n${operator} B // d\n\n${operator} C ${operator} D`);
		expect(readList(`type T = ${edited};\n`, kind).types()).toHaveLength(4);
	});

	it('reads the leading operator across comments and line breaks', () => {
		const led = readList('type T =\n\t// first\n\t| A\n\t| B;\n', 'OrTypeExpression');
		expect(led.delimiter).toBe(Delimiter.Leading);
	});
});

it('an engine option leads every built union with its operator', async () => {
	using engine = await createEngine(typescript, { render: { orTypeExpression: { types: { delimiter: Delimiter.Leading } } } });
	expect(engine.build.orTypeExpression('A', 'B').$render()).toBe('| A | B');
	expect(engine.build.andTypeExpression('A', 'B').$render()).toBe('A & B');
});
