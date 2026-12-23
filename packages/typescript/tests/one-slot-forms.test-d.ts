/**
 * Type-level pins: a form that leaves one slot, and a bare builder whose default form does, take that slot's value.
 * The loose surface takes the config beside it, and neither takes a field the form sets. The node a form builds reads what
 * the form sets.
 *
 * Compile-time only: `pnpm --filter @sittir/typescript type-check`.
 */

import typescript from '../src/index.ts';
import { createEngine } from '@sittir/common';
import type { Expect, FormReads } from '../../types/tests/support/row-is-the-call.ts';
import type { ir as looseIr } from '../src/ir.ts';
import type { ir as strictIr } from '../src/ir-strict.ts';
import type { TSKindId } from '../src/kinds.ts';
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

export type EveryFormReadsWhatItSets = [
	Expect<FormReads<typeof strictIr.objectType.curly, 'opening', TSKindId.Lbrace>>,
	Expect<FormReads<typeof strictIr.objectType.curly, 'closing', TSKindId.Rbrace>>,
	Expect<FormReads<typeof looseIr.objectType.flow, 'opening', TSKindId.LbracePipe>>,
	Expect<FormReads<typeof looseIr.objectType.flow, 'closing', TSKindId.PipeRbrace>>,
	Expect<FormReads<typeof strictIr.interfaceBody.curly, 'opening', TSKindId.Lbrace>>,
	Expect<FormReads<typeof looseIr.interfaceBody.flow, 'closing', TSKindId.PipeRbrace>>,
	Expect<FormReads<typeof strictIr.memberExpression.dot, 'operator', TSKindId.Dot>>,
	Expect<FormReads<typeof strictIr.memberExpression.optional, 'operator', TSKindId.OptionalChain>>,
	Expect<FormReads<typeof looseIr.memberExpression.optional, 'operator', TSKindId.OptionalChain>>
];

export function aFormIsItsKind(): unknown[] {
	const optional = loose.build.memberExpression.optional({ object: 'a', property: 'b' });
	const kind: T.MemberExpression.Bound = optional;
	const kept: TSKindId.OptionalChain = optional.$with.object(loose.build.identifier('c')).operator();
	// @ts-expect-error the default form sets the other operator
	const dotted: T.MemberExpression.Dot.Bound = optional;
	// @ts-expect-error the kind's own builder may have either
	const either: T.MemberExpression.Optional.Bound = loose.build.memberExpression({ object: 'a', property: 'b' });
	return [kind, kept, dotted, either, loose.build.awaitExpression({ expression: optional }), loose.build.awaitExpression(optional)];
}

// @ts-expect-error a form's arguments are its builder's parameters
export type NoRowOfItsOwn = T.MemberExpression.Optional.BuildArgs;
// @ts-expect-error a read gives the kind's own surface
export type NoReadOfItsOwn = T.MemberExpression.Optional.Parsed;
