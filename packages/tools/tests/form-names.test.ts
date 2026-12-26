import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { languageByName } from '../src/languages.ts';

const FORMS = {
	rust: [
		['fn f() { x; }\n', 'expression_statement_terminated', 'expressionStatement.terminated'],
		['fn f() { match a { A => x, _ => y } }\n', 'match_arm_expression', 'matchArm.expression'],
		['fn f() { match a { A => {} _ => y } }\n', 'match_arm_block', 'matchArm.block'],
		['struct S { a: u8 }\n', 'struct_item_named', 'structItem.named'],
		['type F = fn(u8) -> u8;\n', 'function_type_pointer', 'functionType.pointer'],
		['type F = Box<dyn Fn(u8) -> u8>;\n', 'function_type_trait', 'functionType.trait'],
		['type P = *const u8;\n', 'pointer_type_immutable', 'pointerType.immutable'],
		['type P = *mut u8;\n', 'pointer_type_mutable', 'pointerType.mutable'],
		['fn f() { g(&mut x) }\n', 'reference_expression_mutable', 'referenceExpression.mutable'],
		['fn f() { g(&raw const x) }\n', 'reference_expression_raw', 'referenceExpression.raw'],
		['fn f() { g(&raw mut x) }\n', 'reference_expression_raw_mutable', 'referenceExpression.rawMutable'],
		['pub struct S;\n', 'visibility_modifier_public', 'visibilityModifier.public'],
		['pub(crate) struct S;\n', 'visibility_modifier_public_scope', 'visibilityModifier.public.scope'],
		['pub(in a::b) struct S;\n', 'visibility_modifier_public_scope_path', 'visibilityModifier.public.scope.path'],
		['extern "C" { fn f(); }\n', 'foreign_mod_item', 'foreignModItem']
	],
	typescript: [
		['import a from "m";\n', 'import_statement_clause', 'importStatement.clause'],
		['import { a as b } from "m";\n', 'import_specifier_renamed', 'importSpecifier.renamed'],
		['export = x;\n', 'export_assignment_equals', 'exportAssignment.equals'],
		['export default x;\n', 'export_assignment_default', 'exportAssignment.default'],
		['export class C {}\n', 'exported_declaration_plain', 'exportedDeclaration.plain'],
		['export default class C {}\n', 'exported_declaration_default', 'exportedDeclaration.default'],
		['export * from "m";\n', 'export_declaration_all', 'exportDeclaration.all'],
		['export * as n from "m";\n', 'export_declaration_namespace', 'exportDeclaration.namespace'],
		['export { a };\n', 'export_declaration_named', 'exportDeclaration.named'],
		['export { a } from "m";\n', 'export_declaration_from', 'exportDeclaration.from'],
		['for (var a of b) {}\n', 'for_declaration_function_scoped', 'forDeclaration.functionScoped'],
		['for (let a of b) {}\n', 'for_declaration_block_scoped', 'forDeclaration.blockScoped'],
		['for (using a of b) {}\n', 'for_declaration_disposable', 'forDeclaration.disposable'],
		['for (var a = 1; ; ) {}\n', 'for_initializer_function_scoped', 'forInitializerFunctionScoped'],
		['for (let a = 1; ; ) {}\n', 'for_initializer_block_scoped', 'forInitializerBlockScoped'],
		['for (using a = b; ; ) {}\n', 'for_initializer_disposable', 'forInitializerDisposable']
	],
	python: [
		['x = 1\n', 'assignment_untyped', 'assignment.untyped'],
		['x: int = 1\n', 'assignment_typed', 'assignment.typed'],
		['x: int\n', 'assignment_uninitialized', 'assignment.uninitialized'],
		['try:\n    pass\nexcept E as e:\n    pass\n', 'except_clause_exception_named', 'exceptClause.exception.named'],
		['with (a, b):\n    pass\n', 'with_clause_parenthesized', 'withClause.parenthesized']
	]
} as const;

const pascal = (kind: string): string =>
	kind
		.split('_')
		.map((word) => word[0]!.toUpperCase() + word.slice(1))
		.join('');

const builderAt = (build: object, path: string): unknown =>
	path.split('.').reduce<unknown>((at, key) => (at as Readonly<Record<string, unknown>> | undefined)?.[key], build);

describe('a builder form is named for what it means', () => {
	for (const [grammar, forms] of Object.entries(FORMS)) {
		it(`${grammar}: each form reads as its kind and has a builder of the same name`, async () => {
			using engine = await createEngine(await languageByName(grammar));
			const kinds = engine.kinds as unknown as Readonly<Record<string, number>>;
			for (const [source, kind, path] of forms) {
				const root = engine.parse(source) as unknown as { readonly $errors: readonly unknown[] };
				expect(root.$errors, source).toEqual([]);
				expect(kinds[pascal(kind)], `${grammar}: ${kind} is a kind`).toBeTypeOf('number');
				const query = engine.query(root as never) as unknown as {
					readonly $descendants: { ofType(kind: number): Iterable<unknown> };
				};
				expect([...query.$descendants.ofType(kinds[pascal(kind)]!)], `${source} holds ${kind}`).not.toHaveLength(0);
				expect(builderAt(engine.build, path), `build.${path}`).toBeTypeOf('function');
			}
		});
	}
});
