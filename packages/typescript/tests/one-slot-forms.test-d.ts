/**
 * Type-level pins: a form that leaves one slot, and a bare builder whose default form does, take that slot's value.
 * The loose surface takes the config beside it, and neither takes a field the form sets.
 *
 * Compile-time only: `pnpm --filter @sittir/typescript type-check`.
 */

import typescript from '../src/index.ts';
import { createEngine } from '@sittir/common';
import type { Expect, FormTakesRow } from '../../types/tests/support/row-is-the-call.ts';
import type { ir as looseIr } from '../src/ir.ts';
import type { ir as strictIr } from '../src/ir-strict.ts';
import type * as T from '../src/types.ts';

const loose = await createEngine(typescript);
const strict = await createEngine(typescript, { api: 'strict' });

const member = loose.build.propertySignature({ name: 'x' });
const strictMember = strict.build.propertySignature({ name: strict.build.identifier('x') });
const content = strict.build.objectType(strictMember).members();

export function takesTheMembers(): unknown[] {
	return [
		loose.build.objectType(member, member),
		loose.build.objectType([member, member]),
		loose.build.objectType(content),
		loose.build.objectType.curly(member),
		loose.build.objectType.flow(),
		loose.build.interfaceBody(member),
		loose.build.interfaceBody.curly([member]),
		loose.build.interfaceBody.flow(content),
		strict.build.objectType(strictMember, strictMember),
		strict.build.objectType([strictMember]),
		strict.build.objectType(content),
		strict.build.objectType(),
		strict.build.objectType.flow(strictMember),
		strict.build.interfaceBody(strictMember),
		strict.build.interfaceBody.curly(content)
	];
}

export function theLooseSurfaceTakesTheConfigToo(): unknown[] {
	return [
		loose.build.objectType({ members: [member] }),
		loose.build.objectType.curly({ members: [member] }),
		loose.build.interfaceBody.flow({ members: content }),
		loose.build.memberExpression.optional({ object: 'a', property: 'b' })
	];
}

export function theStrictSurfaceTakesTheValueOnly(): unknown[] {
	return [
		// @ts-expect-error the form leaves one slot, so it takes the members
		strict.build.objectType.curly({ members: content }),
		// @ts-expect-error the form leaves one slot, so it takes the members
		strict.build.interfaceBody.flow({ members: content }),
		// @ts-expect-error a config gives the braces too
		strict.build.objectType({ members: content }),
		// @ts-expect-error a config gives the braces too
		strict.build.interfaceBody({ members: content })
	];
}

export function aFieldTheFormSetsIsRefused(): unknown[] {
	return [
		// @ts-expect-error the form sets the braces
		loose.build.objectType.curly({ members: [member], opening: '{' }),
		// @ts-expect-error the form sets the braces
		loose.build.interfaceBody.flow({ members: [member], closing: '|}' }),
		// @ts-expect-error the form sets the operator
		loose.build.memberExpression.optional({ object: 'a', property: 'b', operator: '.' }),
		// @ts-expect-error the kind has no options
		loose.build.memberExpression.dot({ object: 'a', property: 'b' }, 1),
		// @ts-expect-error a statement is no member
		loose.build.objectType.curly(loose.build.breakStatement())
	];
}

export type EveryStrictFormTakesItsRow = [
	Expect<FormTakesRow<typeof strictIr.objectType.curly, T.ObjectType.Curly.BuildArgs>>,
	Expect<FormTakesRow<typeof strictIr.objectType.flow, T.ObjectType.Flow.BuildArgs>>,
	Expect<FormTakesRow<typeof strictIr.interfaceBody.curly, T.InterfaceBody.Curly.BuildArgs>>,
	Expect<FormTakesRow<typeof strictIr.interfaceBody.flow, T.InterfaceBody.Flow.BuildArgs>>,
	Expect<FormTakesRow<typeof strictIr.memberExpression.dot, T.MemberExpression.Dot.BuildArgs>>,
	Expect<FormTakesRow<typeof strictIr.memberExpression.optional, T.MemberExpression.Optional.BuildArgs>>
];

export type EveryLooseFormTakesItsRow = [
	Expect<FormTakesRow<typeof looseIr.objectType.curly, T.ObjectType.Curly.LooseArgs>>,
	Expect<FormTakesRow<typeof looseIr.objectType.flow, T.ObjectType.Flow.LooseArgs>>,
	Expect<FormTakesRow<typeof looseIr.interfaceBody.curly, T.InterfaceBody.Curly.LooseArgs>>,
	Expect<FormTakesRow<typeof looseIr.interfaceBody.flow, T.InterfaceBody.Flow.LooseArgs>>,
	Expect<FormTakesRow<typeof looseIr.memberExpression.dot, T.MemberExpression.Dot.LooseArgs>>,
	Expect<FormTakesRow<typeof looseIr.memberExpression.optional, T.MemberExpression.Optional.LooseArgs>>
];
