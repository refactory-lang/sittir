// An optional slot that holds a list which is never empty reads the list's
// items when the slot is present and `undefined` when it is absent, never an
// empty array: its read is typed `NonEmptyArray<E> | undefined`. Over every
// parsed corpus entry, in both storages, each such slot keeps to that, and each
// is read present at least once.
import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { loadCorpusEntries } from '../src/validate/common.ts';
import { languageByName } from '../src/languages.ts';

const SLOTS: Readonly<Record<string, readonly (readonly [kind: string, slot: string])[]>> = {
	csharp: [
		['AnonymousObjectCreationExpression', 'anonymousObjectMemberDeclarators'],
		['DelegateDeclaration', 'typeParameters'],
		['EnumMemberDeclarationList', 'elements'],
		['ForStatement', 'initializer'],
		['InitializerExpression', 'expressions'],
		['InterfaceDeclaration', 'typeParameters'],
		['LocalFunctionStatement', 'typeParameters'],
		['MethodDeclaration', 'typeParameters'],
		['PropertyPatternClause', 'subpatterns'],
		['SwitchExpression', 'switchExpressionArms'],
		['VariableDeclarator', 'bracketedArgumentList'],
		['WithExpression', 'withInitializers']
	],
	go: [
		['ArgumentList', 'elements'],
		['CallExpressionCall', 'typeArguments'],
		['FunctionDeclaration', 'typeParameters'],
		['LiteralValue', 'elements'],
		['ParameterList', 'elements'],
		['ReturnStatement', 'expressionList'],
		['TypeAlias', 'typeParameters'],
		['TypeSpec', 'typeParameters'],
		['TypeSwitchStatement', 'alias'],
		['VarSpecTyped', 'value']
	],
	java: [
		['AnnotationTypeElementDeclaration', 'dimensions'],
		['ArrayCreationExpressionSized', 'dimensions'],
		['ArrayInitializer', 'variableInitializers'],
		['CatchFormalParameter', 'dimensions'],
		['ClassDeclaration', 'implements'],
		['ClassDeclaration', 'permitting'],
		['ClassDeclaration', 'typeParameters'],
		['ConstructorDeclaration', 'thrown'],
		['ConstructorDeclaration', 'typeParameters'],
		['ElementValueArrayInitializer', 'elementValues'],
		['EnhancedForVariable', 'dimensions'],
		['EnumBody', 'enumConstants'],
		['EnumDeclaration', 'implements'],
		['FormalParameter', 'dimensions'],
		['FormalParametersElementsReceiver', 'formalParametersElementsReceiverGroup'],
		['InterfaceDeclaration', 'extends'],
		['InterfaceDeclaration', 'permitting'],
		['InterfaceDeclaration', 'typeParameters'],
		['MethodDeclaration', 'dimensions'],
		['MethodDeclaration', 'thrown'],
		['MethodDeclaration', 'typeParameters'],
		['RecordDeclaration', 'implements'],
		['RecordDeclaration', 'typeParameters'],
		['ResourceDeclaration', 'dimensions'],
		['TypeParameter', 'bounds'],
		['VariableDeclarator', 'dimensions']
	],
	python: [
		['ArgumentList', 'arguments'],
		['ClassDefinition', 'typeParameters'],
		['ConstructorDeclaration', 'typeParameters'],
		['DictPattern', 'elements'],
		['Dictionary', 'elements'],
		['FunctionDefinition', 'typeParameters'],
		['LambdaExpression', 'parameters'],
		['List', 'elements'],
		['ListPattern', 'elements'],
		['MethodDeclaration', 'typeParameters'],
		['Parameters', 'elements'],
		['PrintStatementChevron', 'arguments'],
		['Tuple', 'elements'],
		['TuplePattern', 'elements'],
		['TypeAliasStatement', 'typeParameters']
	],
	rust: [
		['Arguments', 'elements'],
		['ArrayExpressionList', 'elements'],
		['AssociatedType', 'bounds'],
		['AssociatedType', 'typeParameters'],
		['EnumItem', 'typeParameters'],
		['EnumVariantList', 'elements'],
		['FieldDeclarationList', 'elements'],
		['FieldInitializerList', 'initializers'],
		['FunctionItem', 'typeParameters'],
		['FunctionSignatureItem', 'typeParameters'],
		['FunctionTypePointer', 'typeParameters'],
		['ImplItem', 'typeParameters'],
		['LifetimeParameter', 'bounds'],
		['MacroDefinitionBrace', 'macroRules'],
		['MacroDefinitionBracket', 'macroRules'],
		['MacroDefinitionParen', 'macroRules'],
		['MethodDeclaration', 'typeParameters'],
		['OrderedFieldDeclarationList', 'elements'],
		['ParametersElementsReceiverGroup', 'elements'],
		['SignatureMethodDeclaration', 'typeParameters'],
		['SlicePattern', 'elements'],
		['StructItemNamed', 'typeParameters'],
		['StructItemTuple', 'typeParameters'],
		['StructItemUnit', 'typeParameters'],
		['StructPattern', 'fields'],
		['TraitItem', 'bounds'],
		['TraitItem', 'typeParameters'],
		['TuplePattern', 'elements'],
		['TupleStructPattern', 'arguments'],
		['TypeArgument', 'traitBounds'],
		['TypeBinding', 'typeArguments'],
		['TypeItem', 'typeParameters'],
		['TypeParameter', 'bounds'],
		['UnionItem', 'typeParameters'],
		['UseBounds', 'bounds'],
		['UseList', 'useClauses'],
		['WhereClause', 'wherePredicates']
	],
	scm: [
		['ImmediateString', 'stringContent'],
		['Predicate', 'parameters'],
		['String', 'stringContent']
	],
	typescript: [
		['AbstractClassDeclaration', 'typeParameters'],
		['AbstractMethodSignaturePlain', 'typeParameters'],
		['CallExpressionCall', 'typeArguments'],
		['CallExpressionMember', 'typeArguments'],
		['CallSignature', 'typeParameters'],
		['Class', 'typeParameters'],
		['ClassDeclaration', 'typeParameters'],
		['ClassHeritageExtendsClause', 'implementsClause'],
		['ConstructSignature', 'typeParameters'],
		['ConstructorType', 'typeParameters'],
		['DecoratorCallExpression', 'typeArguments'],
		['EnumBody', 'elements'],
		['ExportClause', 'exportSpecifiers'],
		['ExtendsClauseSingle', 'typeArguments'],
		['FormalParametersElementsReceiverGroup', 'elements'],
		['FunctionDeclaration', 'typeParameters'],
		['FunctionExpression', 'typeParameters'],
		['FunctionSignature', 'typeParameters'],
		['FunctionType', 'typeParameters'],
		['GeneratorFunction', 'typeParameters'],
		['GeneratorFunctionDeclaration', 'typeParameters'],
		['InterfaceBody', 'members'],
		['InterfaceDeclaration', 'extendsTypeClause'],
		['InterfaceDeclaration', 'typeParameters'],
		['MethodDefinitionPlain', 'typeParameters'],
		['MethodSignaturePlain', 'typeParameters'],
		['NamedImports', 'importSpecifiers'],
		['NewExpression', 'typeArguments'],
		['ObjectType', 'members'],
		['TupleType', 'tupleTypeMembers'],
		['TypeAliasDeclaration', 'typeParameters']
	]
};

const SOURCES: Readonly<Record<string, readonly string[]>> = {
	csharp: [
		'class C { void M() { void L<T>() {} } }',
		'unsafe struct S { fixed int x[10]; }',
		'class C { void M<T>() {} }',
		'interface I<T> {}'
	],
	go: ['package main\n\nfunc main() {\n\tf[[]int](1, 2)\n}'],
	java: [
		'enum E implements I, J { A }',
		'sealed class C permits D, F {}',
		'class C<T extends A & B> {}',
		'class C { C() throws E, F {} }',
		'class C { int[] a = {1, 2}; }',
		'@A({1, 2}) class C {}',
		'class C { <T> C() {} }',
		'interface I<T> {}',
		'class C { <T> void m() {} }',
		'@interface A { int f()[]; }',
		'class C { int[][] a = new int[1][]; int b[]; int f(int x[])[] { return x; } }',
		'class C { void m() { try (R r[] = x) { } catch (E e[]) { } for (int y[] : z) { } } }',
		'class C { void m(C this, int x) {} }'
	],
	python: ['[a, b] = c', 'for [a, b] in c:\n    pass', 'class C[T]:\n    def __init__[U](self):\n        pass\n    def m[U](self):\n        pass'],
	rust: [
		"fn f<'a: 'b + 'c>() {}",
		'trait T { fn f<U>(); fn m<U>(&self); }',
		'extern "C" { fn f<T>(); }',
		"type F = for<'a> Fn(&'a u8);",
		'macro_rules! m ( () => {} );',
		'struct S<T>;',
		'union U<T> { a: T }',
		'impl S { fn m<T>(&self) {} }'
	],
	typescript: [
		'abstract class C<T> {}',
		'abstract class C { abstract m<T>(): void; }',
		'const c = class<T> {};',
		'interface I { new <T>(): I; m<T>(): void; }',
		'const f = function <T>() {};',
		'type F = <T>() => void;',
		'const g = function* <T>() {};',
		'class C { m<T>() {} }',
		'interface I<T> {}'
	]
};

type Node = Record<string, unknown> & { readonly $type: number };

const isNode = (value: unknown): value is Node =>
	typeof value === 'object' && value !== null && typeof (value as { $type?: unknown }).$type === 'number';

describe.each(['arena', 'object'] as const)('an optional slot holding a never-empty list never reads an empty one, %s storage', (nodeStorage) => {
	for (const [grammar, slots] of Object.entries(SLOTS)) {
		it(`${grammar}: each such slot reads its items or undefined over the parsed corpus`, async () => {
			using engine = await createEngine(await languageByName(grammar), { nodeStorage });
			const kinds = engine.kinds as unknown as Readonly<Record<string, number>>;
			const byKind = new Map<number, string[]>();
			for (const [kind, slot] of slots) {
				const id = kinds[kind];
				expect(id, `${grammar}: ${kind} is a kind`).toBeTypeOf('number');
				byKind.set(id!, [...(byKind.get(id!) ?? []), slot]);
			}
			const seen = new Set<string>();
			for (const entry of [...loadCorpusEntries(grammar), ...(SOURCES[grammar] ?? []).map((source) => ({ name: source, source }))]) {
				let root: unknown;
				try {
					root = engine.parse(`${entry.source}\n`);
				} catch {
					continue;
				}
				if (!isNode(root)) continue;
				const query = engine.query(root as never) as unknown as { readonly $descendants: { ofType(kind: number): Iterable<Node> } };
				for (const [kind, kindSlots] of byKind) {
					for (const node of query.$descendants.ofType(kind)) {
						for (const slot of kindSlots) {
							const read = (node[slot] as () => unknown).call(node);
							if (read === undefined) continue;
							expect(Array.isArray(read), `${grammar} ${entry.name}: ${slot} reads an array`).toBe(true);
							expect((read as readonly unknown[]).length, `${grammar} ${entry.name}: ${slot} reads no empty array`).toBeGreaterThan(0);
							seen.add(`${kind}.${slot}`);
						}
					}
				}
			}
			expect(slots.filter(([kind, slot]) => !seen.has(`${kinds[kind]}.${slot}`)).map(([kind, slot]) => `${kind}.${slot}`)).toEqual([]);
		}, 300_000);
	}
});
