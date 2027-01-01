import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { Delimiter } from '@semmetree/common/utils';
import typescript from '../src/index.ts';

const trusting = await createEngine(typescript);
const verifying = await createEngine(typescript, { verifyStructure: 'runtime' });
const trustingStrict = await createEngine(typescript, { api: 'strict' });
const verifyingStrict = await createEngine(typescript, { verifyStructure: 'runtime', api: 'strict' });

type Loose = (input: unknown) => { $render(): string };
type Strict = (...input: unknown[]) => { $render(): string };
const switchCase = (engine: typeof trustingStrict) => engine.build.switchCase as unknown as Loose;
const coerceSwitchCase = (engine: typeof trusting) => engine.build.switchCase as unknown as Loose;
const coerceSwitchBody = (engine: typeof trusting) => engine.build.switchBody as unknown as Loose;
const block = (engine: typeof trusting) => engine.build.statementBlock as unknown as Strict;
const array = (engine: typeof trusting) => engine.build.array as unknown as Strict;

describe("verifyStructure: 'runtime' refuses what a builder was not given a place for", () => {
	it('refuses a config key the kind does not declare, at the call', () => {
		expect(() => switchCase(verifyingStrict)({ labels: verifyingStrict.build.identifier('a'), body: [] })).toThrow("switch_case: undeclared config key 'body'");
		expect(() => coerceSwitchCase(verifying)({ labels: verifying.build.identifier('a'), body: [] })).toThrow("switch_case: undeclared config key 'body'");
	});

	it('refuses an undeclared key in a config nested in a parent', () => {
		const label = verifying.build.identifier('a');
		expect(() => coerceSwitchBody(verifying)([{ $type: verifying.kinds.SwitchCase, labels: label, body: [] }])).toThrow(
			"switch_case: undeclared config key 'body'"
		);
	});

	it('refuses an absent item in a list the builder takes as rest arguments', () => {
		const statement = verifying.build.expressionStatement(verifying.build.identifier('a'));
		expect(() => block(verifying)(statement, null)).toThrow('statement_block.statements: absent item at index 1');
		expect(() => block(verifying)(undefined)).toThrow('statement_block.statements: absent item at index 0');
	});

	it('refuses an absent item in a list held by a config key', () => {
		const label = verifyingStrict.build.identifier('a');
		expect(() => switchCase(verifyingStrict)({ labels: label, statements: [null] })).toThrow('switch_case.statements: absent item at index 0');
	});

	it('refuses an absent item behind a leading options argument', () => {
		const statement = verifying.build.expressionStatement(verifying.build.identifier('a'));
		const coerceBlock = verifying.build.statementBlock as unknown as Strict;
		expect(() => coerceBlock({}, [statement, null])).toThrow('statement_block.statements: absent item at index 1');
		expect(() => coerceBlock({}, { statements: [statement, null] })).toThrow('statement_block.statements: absent item at index 1');
	});

	it("takes a list's options as keys of its config, as beside its items", () => {
		const { build, kinds } = verifying;
		const items = [build.propertySignature({ name: 'a' }), build.propertySignature({ name: 'b' })] as const;
		const options = { separator: kinds.Comma, delimiter: Delimiter.Trailing } as const;
		expect(build.objectTypeContent({ items, ...options }).$render().toString()).toBe(build.objectTypeContent(options, items).$render().toString());
		expect(build.array({ elements: ['a', 'b'] }).$render().toString()).toBe('[a, b]');
		const content = build.objectTypeContent as unknown as Loose;
		expect(() => content({ items, ...options, stray: 1 })).toThrow("object_type_content: undeclared config key 'stray'");
	});

	it('refuses an undeclared key through a refine form', () => {
		const optional = verifying.build.memberExpression.optional as unknown as Loose;
		expect(() => optional({ object: 'a', property: 'b', stray: 1 })).toThrow("member_expression: undeclared config key 'stray'");
		const { build } = verifyingStrict;
		const strictOptional = build.memberExpression.optional as unknown as Loose;
		expect(() => strictOptional({ object: build.identifier('a'), property: build.identifier('b'), stray: 1 })).toThrow("member_expression: undeclared config key 'stray'");
	});

	it('refuses any config a strict builder takes no config for', () => {
		const objectType = verifyingStrict.build.objectType as unknown as Loose;
		expect(() => objectType({ members: undefined, stray: 1 })).toThrow('ObjectTypeContent.items: a strict factory takes a built node, not a object at index 0');
	});

	it('accepts the declared key and a list of built items', () => {
		const label = verifyingStrict.build.identifier('a');
		expect(switchCase(verifyingStrict)({ labels: label, statements: [] }).$render()).toBe('case a:');
	});

	it('accepts a null hole in a list that holds holes', () => {
		const a = verifying.build.identifier('a');
		expect(array(verifying)(a, null, a).$render()).toBe('[a,, a]');
	});
});

describe("verifyStructure: 'compileTimeOnly' stays silent on the same input", () => {
	it('builds past an undeclared key and an absent item', () => {
		const label = trusting.build.identifier('a');
		expect(coerceSwitchCase(trusting)({ labels: label, body: [] }).$render()).toBe('case a:');
		expect(switchCase(trustingStrict)({ labels: trustingStrict.build.identifier('a'), statements: [null] }).$render()).toBe('case a:');
		expect(coerceSwitchBody(trusting)([{ $type: trusting.kinds.SwitchCase, labels: label, body: [] }]).$render()).toBe('{\n  case a:\n}');
	});
});
