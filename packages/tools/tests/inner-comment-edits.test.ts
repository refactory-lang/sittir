// A comment, or a text the parser made nothing of, can stand inside a node and
// beside none of its children. An edit that gives the node a child is refused
// while it does, and names the kind: nothing says on which side of the child it
// belongs. A child the parser had to make up holds no comment either, so the
// edit that replaces it is refused as well. The node stays as it was.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { languageByName } from '../src/languages.ts';

const items = (value: unknown): readonly unknown[] => (typeof value === 'object' && value !== null && !('$type' in value) && Symbol.iterator in value ? [...(value as Iterable<unknown>)] : [value]);

describe.each(['object', 'arena'] as const)('an edit of a node with something inside it, %s storage', (nodeStorage) => {
	const expectRefused = async (grammar: string, kind: string, slot: string, source: string, other: string, itself: boolean): Promise<void> => {
		using engine = (await createEngine(await languageByName(grammar), { nodeStorage })) as any;
		const found = (text: string): any => [...engine.query(engine.parse(text)).$descendants.ofType(engine.kinds[kind])][0];
		const node = found(source);
		const printed = String(engine.render(node));
		expect(printed).toContain('/* c */');
		const refusal = /trivia: \w+ holds inner comments; move them to leading\/trailing on the new child$/;
		const given = found(other)[slot]();
		for (const value of itself ? [node[slot](), given] : [given]) expect(() => node.$with[slot](...items(value))).toThrow(refusal);
		expect(() => node.$withEdits((draft: any) => void (draft[slot] = given))).toThrow(refusal);
		expect(String(engine.render(node))).toBe(printed);
	};

	it.each([
		['typescript', 'a parameter the parser had to make up', 'SetterParameters', 'parameter', 'class C { set x(/* c */) {} }\n', 'class C { set x(v) {} }\n'],
		['typescript', 'an operand that is missing', 'IndexTypeQuery', 'type', 'type A = keyof /* c */;\n', 'type A = keyof B;\n'],
		['csharp', 'an attribute the parser had to make up', 'AttributeList', 'attributes', 'class A { [/* c */] int x; }\n', 'class A { [B] int x; }\n'],
		['python', 'a statement cut short, which the parser made nothing of', 'SuiteBlock', 'block', 'if x:\n  async for /* c */ # c\n  y\n', 'if x:\n  y\n']
	])('%s: is refused with %s, whether the edit gives its own value or another', async (grammar, _with, kind, slot, source, other) => {
		await expectRefused(grammar, kind, slot, source, other, true);
	});

	it.each([
		['typescript', 'no label', 'BreakStatement', 'label', 'for (;;) break/* c */;\n', 'l: for (;;) break l;\n'],
		['java', 'no annotation', 'Dimension', 'attributes', 'class A { int a[/* c */]; }\n', 'class A { int a @B []; }\n'],
		['csharp', 'no attribute', 'AccessorDeclaration', 'attributes', 'class A { int x { get/* c */; } }\n', 'class A { int x { [B] get; } }\n'],
		['typescript', 'no statement', 'StatementBlock', 'statements', 'function f() {/* c */}\n', 'function f() { a; }\n']
	])('%s: is refused with %s, when the edit gives one', async (grammar, _with, kind, slot, source, other) => {
		await expectRefused(grammar, kind, slot, source, other, false);
	});

	it.each([
		['typescript', 'StatementBlock', 'statements', 'function f() {/* c */}\n'],
		['rust', 'Block', 'trailingExpression', 'fn f() {/* c */}\n']
	])('%s: keeps it where the kind has an inner side and nothing comes in', async (grammar, kind, slot, source) => {
		using engine = (await createEngine(await languageByName(grammar), { nodeStorage })) as any;
		const [node] = [...engine.query(engine.parse(source)).$descendants.ofType(engine.kinds[kind])] as any[];
		expect(String(engine.render(node.$with[slot](...items(node[slot]()))))).toContain('/* c */');
	});

	it.each([
		['typescript', 'ObjectType', 'members', 'type T = { /* c */ };\n', '{ /* c */ }'],
		['typescript', 'InterfaceBody', 'members', 'interface I { /* c */ }\n', '{ /* c */ }'],
		['java', 'ArrayType', 'element', 'class A { int[/* c */] x; }\n', 'int[/* c */]'],
		['java', 'VariableDeclarator', 'name', 'class A { int x[/* c */]; }\n', 'x[/* c */]'],
		['java', 'FieldDeclaration', 'modifiers', 'class A { public /* c */ static int x; }\n', 'public /* c */ static int x;'],
		['csharp', 'AccessorDeclaration', 'name', 'class A { int x { get /* c */; } }\n', 'get /* c */;'],
		['csharp', 'TypeArgumentList', 'types', 'class A { Type t = typeof(D<,/* c */,>); }\n', '<,/* c */,>'],
		['scm', 'NamedNodePlain', 'elements', '(_ ; c\n)\n', '(_ ; c\n)'],
		['python', 'ComparisonOperatorComparator', 'primaryExpression', 'x = (a not  # c\n     in b)\n', 'not  # c\n     in b'],
		['python', 'ComparisonOperatorComparator', 'primaryExpression', 'x = (a is  # c\n     not b)\n', 'is  # c\n     not b'],
		['python', 'ComparisonOperatorComparator', 'primaryExpression', 'x = (a not in  # c\n     b)\n', 'not in  # c\n     b']
	])('%s: %s keeps one beside its words and brackets when %s gets its own value: %j', async (grammar, kind, slot, source, kept) => {
		using engine = (await createEngine(await languageByName(grammar), { nodeStorage })) as any;
		const [node] = [...engine.query(engine.parse(source)).$descendants.ofType(engine.kinds[kind])] as any[];
		expect(String(engine.render(node.$with[slot](...items(node[slot]()))))).toBe(kept);
	});
});
