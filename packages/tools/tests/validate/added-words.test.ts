import { createEngine } from '@sittir/common';
import { describe, expect, it } from 'vitest';
import { type Builder, type Node, outcomeOf, type Root, written } from './typed-calls.ts';

interface Given {
	readonly grammar: string;
	readonly source: string;
	readonly text: string;
	readonly name: string;
	readonly input: (node: Node) => unknown;
	readonly slotWrites: string;
	readonly adds: string;
}

const CASES: readonly Given[] = [
	{ grammar: 'java', source: 'import a.b;', text: 'a.b', name: 'parenthesizedExpression', input: (node) => node, slotWrites: '(a.b)', adds: 'this' },
	{ grammar: 'java', source: 'import a.b;', text: 'a.b', name: 'variableDeclarator', input: (value) => ({ name: 'x', value }), slotWrites: 'x=a.b', adds: 'this' },
	{ grammar: 'go', source: 'package p\nvar x interface{}', text: 'interface{}', name: 'fieldDeclarationArm', input: (type) => ({ type }), slotWrites: 'interface{}', adds: '*' },
	{ grammar: 'go', source: 'package p\nvar x []int', text: '[]int', name: 'fieldDeclarationArm', input: (type) => ({ type }), slotWrites: '[]int', adds: '*' },
	{ grammar: 'python', source: 'a.b', text: 'a.b', name: 'caseClause', input: (pattern) => ({ pattern, body: ['pass'] }), slotWrites: 'casea.b:pass', adds: ',' }
];

describe('a builder given a node its slot does not take', () => {
	it.each(CASES)('$grammar $name adds no "$adds" to it', async ({ grammar, source, text, name, input, slotWrites }) => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		const outcome = async (verifyStructure: 'runtime' | 'compileTimeOnly'): Promise<string> => {
			using engine = await createEngine(lang, { nodeStorage: 'object', verifyStructure });
			const root = engine.parse(source) as unknown as Root;
			const node = [...root.$query().$descendants].findLast((found) => written(String(found)) === text)!;
			const build = (engine.build as unknown as Record<string, Builder>)[name]!;
			return outcomeOf(() => build(input(node)));
		};
		expect(await outcome('runtime')).toMatch(/^throws/);
		expect(await outcome('compileTimeOnly')).toBe(slotWrites);
	});
});
