import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

type Read = Record<string, (() => unknown) | unknown> & { readonly $type: number; $render(): string };

const engines = {
	arena: await sharedEngine(() => createEngine(language, { nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { nodeStorage: 'object' }))
};

const holding: readonly (readonly [string, string, string, string, string])[] = [
	['a group continuation names its range variable', 'var q = from x in xs group x by x into g select g;', 'QueryContinuation', 'target', 'g'],
	['a select continuation names its range variable', 'var q = from x in xs select x into y select y;', 'QueryContinuation', 'target', 'y'],
	['yield return holds a literal', 'class C { IEnumerable<int> F() { yield return 1; } }', 'YieldStatement', 'expression', '1'],
	['yield return holds a name', 'class C { IEnumerable<int> F() { yield return x; } }', 'YieldStatement', 'expression', 'x']
];

const named: readonly (readonly [string, string])[] = [
	['var y = yield;', 'yield'],
	['var y = into;', 'into']
];

describe.each(Object.entries(engines))('a C# contextual keyword, in %s storage', (_, engine) => {
	const kinds = engine.kinds as unknown as Record<string, number>;
	const read = (source: string, kind: string): readonly Read[] => {
		const parsed = engine.parse(source);
		expect(parsed.$errors).toHaveLength(0);
		expect(String(engine.render(parsed as never))).toBe(source);
		return [...parsed.$query().$descendants.ofType(kinds[kind] as never)] as unknown as Read[];
	};

	it.each(holding)('is the keyword its statement spells, not slot content: %s', (_, source, kind, slot, text) => {
		const found = read(source, kind);
		expect(found).toHaveLength(1);
		expect((found[0]![slot] as () => Read | undefined)()?.$render()).toBe(text);
	});

	it('is the statement itself where nothing follows: yield break', () => {
		expect(read('class C { IEnumerable<int> F() { yield break; } }', 'YieldStatementBreak')).toHaveLength(1);
	});

	it.each(named)('is a name where the parser shows it as one: %s', (source, text) => {
		expect(read(source, 'Identifier').map((name) => name.$render())).toEqual(['y', text]);
	});
});
