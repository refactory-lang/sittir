import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { sharedEngine } from '@semmetree/common/testing';
import language from '../src/index.ts';

const engines = {
	arena: await sharedEngine(() => createEngine(language, { nodeStorage: 'arena' })),
	object: await sharedEngine(() => createEngine(language, { nodeStorage: 'object' }))
};

type Engine = (typeof engines)['arena'];
type Leaf = { readonly $type: number; $text(): string };
type Accessors = Record<string, () => unknown>;

const repo = join(import.meta.dirname, '../../..');

function identifiersIn(engine: Engine, source: string): Leaf[] {
	const parsed = engine.parse(source);
	expect(parsed.$errors).toHaveLength(0);
	const kinds = engine.kinds as unknown as Record<string, number>;
	return [...parsed.$query().$descendants.ofType(kinds.Identifier as never)] as unknown as Leaf[];
}

function filesUnder(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		return statSync(path).isDirectory() ? filesUnder(path) : [path];
	});
}

describe.each(Object.entries(engines))("C#'s identifier is the word, a text leaf, in %s storage", (_, engine) => {
	const kinds = engine.kinds as unknown as Record<string, number>;
	const ir = engine.build as unknown as Record<string, (text: string) => Leaf>;

	it.each([
		['var y = x;', ['y', 'x']],
		['var from = x;', ['from', 'x']],
		['int select = 1;', ['select']],
		['var y = from;', ['y', 'from']]
	])('%s reads each name as an identifier holding its text, a contextual keyword among them', (source, names) => {
		const identifiers = identifiersIn(engine, source);
		expect(identifiers.map((node) => typeof node.$text)).toEqual(names.map(() => 'function'));
		expect(identifiers.map((node) => node.$text())).toEqual(names);
	});

	it.each(['y', 'x', 'from', 'select', 'var'])('%s builds as an identifier from its text', (name) => {
		const built = ir.identifier!(name);
		expect(built.$type).toBe(kinds.Identifier);
		expect(built.$text()).toBe(name);
		expect(String(engine.render(built as never))).toBe(name);
	});

	it.each(['var y = x;', 'var from = x;', 'int select = 1;', 'var y = from;'])('%s renders and parses back with the same names', (source) => {
		const rendered = String(engine.render(engine.parse(source) as never));
		expect(identifiersIn(engine, rendered).map((node) => node.$text())).toEqual(identifiersIn(engine, source).map((node) => node.$text()));
	});

	it('still reads `from x in xs select x` as a query expression', () => {
		const parsed = engine.parse('var q = from x in xs select x;');
		expect(parsed.$errors).toHaveLength(0);
		expect([...parsed.$query().$descendants.ofType(kinds.QueryExpression as never)]).toHaveLength(1);
	});

	const firstOf = (source: string, kind: string): Accessors => {
		const parsed = engine.parse(source);
		expect(parsed.$errors).toHaveLength(0);
		return [...parsed.$query().$descendants.ofType(kinds[kind] as never)][0] as unknown as Accessors;
	};

	it('x => x reads its parameter as an identifier', () => {
		const parameter = firstOf('var f = x => x;', 'LambdaExpression').parameters!() as Leaf;
		expect([parameter.$type, parameter.$text()]).toEqual([kinds.Identifier, 'x']);
	});

	it('var (a, b) = t; reads each tuple pattern element as an identifier', () => {
		const elements = firstOf('var (a, b) = t;', 'TuplePattern').elements!() as Leaf[];
		expect(elements.map((element) => [element.$type, element.$text()])).toEqual([
			[kinds.Identifier, 'a'],
			[kinds.Identifier, 'b']
		]);
	});

	it('a contextual keyword labelling a statement reads as the identifier in its label slot', () => {
		const label = firstOf('class C { void M() { from: return; } }', 'LabeledStatement').label!() as Leaf;
		expect([label.$type, label.$text()]).toEqual([kinds.Identifier, 'from']);
	});

	it('#pragma warning disable CS0168, 414 reads its two elements, an identifier and an integer literal, and builds back', () => {
		const pragmaOf = (source: string): Accessors => {
			const parsed = engine.parse(source);
			expect(parsed.$errors).toHaveLength(0);
			const declaration = [...parsed.$query().$descendants.ofType(kinds.ClassDeclaration as never)][0] as unknown as { $trivia: { leading(): Accessors[] } };
			return declaration.$trivia.leading()[0]!;
		};
		const elementsOf = (pragma: Accessors) => ((pragma.content!() as Accessors).elements!() as Leaf[]).map((element) => [element.$type, String(element)]);
		const pragma = pragmaOf('#pragma warning disable CS0168, 414\nclass C {}');
		expect(elementsOf(pragma)).toEqual([
			[kinds.Identifier, 'CS0168'],
			[kinds.IntegerLiteralDecimal, '414']
		]);
		const arm = pragma.content!() as Accessors;
		const { preprocPragma } = engine.build as unknown as { preprocPragma: { arm1(config: Record<string, unknown>): unknown } };
		const built = preprocPragma.arm1({ operator: arm.operator!(), elements: arm.elements!(), preprocIfText2: pragma.preprocIfText2!() });
		expect(elementsOf(pragmaOf(`${String(engine.render(built as never))}class C {}`))).toEqual(elementsOf(pragma));
	});

	it.each(['int class = 1;', 'int foreach = 1;', 'void M(int lock) {}'])('%s errors: a reserved keyword is no name', (source) => {
		expect(engine.parse(source).$errors.length).toBeGreaterThan(0);
	});

	it('var @class = 1; reads its verbatim name', () => {
		expect(identifiersIn(engine, 'var @class = 1;').map((node) => node.$text())).toEqual(['@class']);
	});

	it("refuses to build identifier 'class'", () => {
		expect(() => ir.identifier!('class')).toThrow("identifier: 'class' is a reserved word");
	});
});

describe("C#'s generated outputs", () => {
	it.each([
		['identifier_token', /identifier_token|IdentifierToken/],
		['implicit_parameter', /implicit_parameter|ImplicitParameter/],
		['tuple_pattern_element_name', /tuple_pattern_element_name|TuplePatternElementName/]
	])('name no %s kind', (_, pattern) => {
		const dirs = ['packages/csharp/src', 'packages/csharp/.smtree/src', 'rust/crates/semmetree-csharp/src'].map((dir) => join(repo, dir));
		const naming = dirs.flatMap(filesUnder).filter((file) => pattern.test(readFileSync(file, 'utf8')));
		expect(naming.map((file) => file.slice(repo.length + 1))).toEqual([]);
	});
});

describe("C#'s reserved keywords", () => {
	const read = (path: string) => JSON.parse(readFileSync(join(repo, path), 'utf8'));
	const contextual: string[] = read('packages/csharp/node_modules/tree-sitter-csharp/src/grammar.json').rules._reserved_identifier.members.map((member: { value: string }) => member.value);
	type Rule = { type: string; value?: string; members?: Rule[]; content?: Rule };
	const stringTokens = (rule: Rule, into: Set<string>): Set<string> => {
		const whole = rule.type === 'TOKEN' || rule.type === 'IMMEDIATE_TOKEN' ? rule.content : rule;
		if (whole?.type === 'STRING') into.add(whole.value!);
		else if (whole === rule) for (const child of rule.members ?? (rule.content ? [rule.content] : [])) stringTokens(child, into);
		return into;
	};
	const grammar = read('packages/csharp/.smtree/src/grammar.json');
	const tokens = Object.values(grammar.rules as Record<string, Rule>).reduce((into, rule) => stringTokens(rule, into), new Set<string>());
	const reserved: string[] = grammar.reserved?.global?.map((member: Rule) => member.value) ?? [];

	it('are the global reserved set', () => {
		expect(reserved).toContain('class');
	});

	it("hold none of upstream's contextual keywords", () => {
		expect(reserved.filter((word) => contextual.includes(word))).toEqual([]);
	});

	it('are each a keyword token of the grammar', () => {
		expect(reserved.filter((word) => !tokens.has(word))).toEqual([]);
	});
});
