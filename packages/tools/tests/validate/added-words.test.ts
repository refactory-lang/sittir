import { createEngine } from '@sittir/common';
import { describe, expect, it } from 'vitest';
import { type Builder, type Call, type Node, outcomeOf, refusals, type Root, written } from './typed-calls.ts';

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

interface Whole {
	readonly grammar: string;
	readonly source: string;
	readonly kind: string;
	readonly builder: string;
	readonly form: string;
	readonly config: string;
}

const WHOLE: readonly Whole[] = [
	{ grammar: 'rust', source: 'fn f() { a..b; }', kind: 'RangeExpressionBounded', builder: 'rangeExpressionBounded', form: 'inclusive', config: "{ start: 'a', end: 'b' }" },
	{ grammar: 'typescript', source: 'a.b;', kind: 'MemberExpression', builder: 'memberExpression', form: 'optional', config: "{ object: 'a', property: 'b' }" },
	{ grammar: 'java', source: 'class A { Object a = this::x; }', kind: 'MethodReference', builder: 'methodReference', form: 'super', config: "{ method: 'x' }" },
	{ grammar: 'csharp', source: 'interface I<V> {}', kind: 'TypeParameter', builder: 'typeParameter', form: 'in', config: "{ name: 'T' }" },
	{ grammar: 'regex', source: '(?<a>b)', kind: 'NamedCapturingGroup', builder: 'namedCapturingGroup', form: 'lparenQmarkPLt', config: "{ groupName: 'a', pattern: build.term('b') }" },
	{ grammar: 'scm', source: '(a)', kind: 'NamedNodePlain', builder: 'namedNodePlain', form: 'underscore', config: "{}" }
];

describe('a builder that sets a slot of its kind itself, given a whole node', () => {
	it.each(WHOLE)('$grammar $builder $form throws, and does not return the node without what it sets', async ({ grammar, source, kind, builder, form }) => {
		const lang = (await import(`../../../${grammar}/src/index.ts`)).default;
		for (const verifyStructure of ['runtime', 'compileTimeOnly'] as const) {
			using engine = await createEngine(lang, { nodeStorage: 'object', verifyStructure });
			const root = engine.parse(source) as unknown as Root;
			const own = (engine.kinds as unknown as Record<string, number>)[kind];
			const node = [...root.$query().$descendants].findLast((found) => found.$type === own)!;
			const build = (engine.build as unknown as Record<string, Record<string, Builder>>)[builder]![form]!;
			expect(outcomeOf(() => build(node as never)), verifyStructure).toMatch(/^throws.*takes a config, not a node/);
		}
	});

	it.each(WHOLE)('$grammar $builder $form takes a config by type, and refuses a node', ({ grammar, kind, builder, form, config }) => {
		const call = (given: string): Call => ({ what: given, text: `build.${builder}.${form}(${given});`, build: () => undefined });
		const [taken, bound, parsed] = [call(config), call(`null as never as T.${kind}.Bound`), call(`null as never as T.${kind}.Parsed`)];
		expect([...refusals(grammar, [taken, bound, parsed])]).toEqual([bound, parsed]);
	});
});
