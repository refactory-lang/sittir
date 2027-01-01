import { describe, expect, it } from 'vitest';
import { createEngine } from '@semmetree/common';
import { portableOn, sharedEngine } from '@semmetree/common/testing';
import rust from '../src/index.ts';
import type { portableBuild } from '../src/portable/build.ts';

type InputOf<F extends (input: never) => unknown> = Parameters<F>[0];

const generic = { $path: 'type.expression.instantiation', type: 'Vec', typeArguments: [{ $path: 'element.type_argument', argument: 'u8' }] } as const;
const turbofish = { $path: 'type.expression.instantiation.turbofish', type: 'Vec', typeArguments: [{ $path: 'element.type_argument', argument: 'u8' }] } as const;
const binding = { $path: 'macro.identifier.metavariable.expression', name: { $path: 'macro.identifier.metavariable', $value: 'x' } } as const;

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
	rules: [{ $path: 'macro.clause.case.match', matcher: { $path: 'macro.token_tree.paren', tokens: [binding] }, transcriber: { $path: 'macro.token_tree.brace', tokens: [] } }]
};

export const transcriberBinding: InputOf<typeof portableBuild.declaration.macro> = {
	$path: 'declaration.macro',
	name: 'm',
	rules: [
		{
			$path: 'macro.clause.case.match',
			matcher: { $path: 'macro.token_tree.paren', tokens: [] },
			// @ts-expect-error a binding belongs to a matcher, and a transcriber tree takes none
			transcriber: { $path: 'macro.token_tree.brace', tokens: [binding] }
		}
	]
};

const engine = await sharedEngine(() => createEngine(rust, { api: 'strict' }));
const runtime = await portableOn(engine);

describe('a holder arm builds only what its seats place, and its input type says so', () => {
	it('builds a binding in a matcher', () => {
		expect(String(engine.render(runtime.build(matcherBinding) as never))).toContain('$x:expr');
	});

	it('refuses a binding in a transcriber at run time, as its type does', () => {
		expect(() => runtime.build(transcriberBinding)).toThrow('macro.token_tree.brace.tokens takes no macro.identifier.metavariable.expression');
	});

	it("refuses a generic type qualifying an expression's path at run time, as its type does", () => {
		expect(() => runtime.build(expressionQualifier)).toThrow('identifier.qualified.qualifier takes no type.expression.instantiation');
	});
});
