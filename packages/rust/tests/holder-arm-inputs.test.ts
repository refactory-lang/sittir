import { describe, expect, it } from 'vitest';
import { createEngine } from '@sittir/common';
import { portableRuntime, scopeBuilders } from '@sittir/common/engine';
import { sharedEngine } from '@sittir/common/testing';
import rust from '../src/index.ts';
import { portableBuild } from '../src/portable/build.ts';

type InputOf<F extends (input: never) => unknown> = Parameters<F>[0];

const generic = { $path: 'type.expression.instantiation', type: 'Vec', typeArguments: [{ $path: 'element.type_argument', argument: 'u8' }] } as const;
const turbofish = { $path: 'type.expression.instantiation.turbofish', type: 'Vec', typeArguments: [{ $path: 'element.type_argument', argument: 'u8' }] } as const;
const binding = { $path: 'element.macro.token_binding', name: { $path: 'identifier.metavariable', $value: 'x' }, fragment: 'expr' } as const;

export const typeQualifier: InputOf<typeof portableBuild.clause.bounds.removed> = { type: { $path: 'identifier.qualified', qualifier: generic, name: 'Item' } };

export const expressionQualifier: InputOf<typeof portableBuild.declaration.constant> = {
	$path: 'declaration.constant',
	name: 'C',
	type: 'u8',
	// @ts-expect-error a generic type qualifies a path in a type, and an expression's path takes the turbofish form
	value: { $path: 'identifier.qualified', qualifier: generic, name: 'new' }
};

export const structPatternQualifier: InputOf<typeof portableBuild.pattern.expression.call.construct> = {
	type: { $path: 'identifier.qualified', qualifier: turbofish, name: 'V' },
	fields: []
};

export const structPatternGenericQualifier: InputOf<typeof portableBuild.pattern.expression.call.construct> = {
	// @ts-expect-error a struct pattern's path takes the turbofish form, as an expression's path does
	type: { $path: 'identifier.qualified', qualifier: generic, name: 'V' },
	fields: []
};

export const matcherBinding: InputOf<typeof portableBuild.declaration.macro> = {
	$path: 'declaration.macro',
	name: 'm',
	rules: [{ $path: 'clause.macro.rule', left: { $path: 'element.macro.token_tree.pattern.paren', tokens: [binding] }, right: { $path: 'element.macro.token_tree.brace', tokens: [] } }]
};

export const transcriberBinding: InputOf<typeof portableBuild.declaration.macro> = {
	$path: 'declaration.macro',
	name: 'm',
	rules: [
		{
			$path: 'clause.macro.rule',
			left: { $path: 'element.macro.token_tree.pattern.paren', tokens: [] },
			// @ts-expect-error a binding belongs to a matcher, and a transcriber tree takes none
			right: { $path: 'element.macro.token_tree.brace', tokens: [binding] }
		}
	]
};

const engine = await sharedEngine(() => createEngine(rust, { api: 'strict' }));
const runtime = await portableRuntime(engine);
const generated = scopeBuilders(engine, portableBuild) as unknown as {
	readonly declaration: { readonly constant: (input: object) => unknown; readonly macro: (input: object) => unknown };
};

describe('a holder arm builds only what its seats place, and its input type says so', () => {
	it('builds a binding in a matcher as the interpreter builds it', () => {
		const text = String(engine.render(generated.declaration.macro(matcherBinding) as never));
		expect(text).toContain('$x:expr');
		expect(text).toBe(String(engine.render(runtime.build(matcherBinding as never) as never)));
	});

	it('refuses a binding in a transcriber at run time, as its type does', () => {
		expect(() => generated.declaration.macro(transcriberBinding)).toThrow('element.macro.token_binding is not generated');
	});

	it("refuses a generic type qualifying an expression's path at run time, as its type does", () => {
		expect(() => generated.declaration.constant(expressionQualifier)).toThrow('type.expression.instantiation is not generated');
	});
});
