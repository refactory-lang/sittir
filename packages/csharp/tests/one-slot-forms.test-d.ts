/**
 * Type-level pins: a form that leaves one slot takes that slot's value. The loose surface takes the config beside it,
 * and neither takes the field the form sets.
 *
 * Compile-time only: `pnpm --filter @semmetree/csharp type-check`.
 */

import csharp from '../src/index.ts';
import { createEngine } from '@semmetree/common';
import type { Expect, FormReads } from '../../types/tests/support/row-is-the-call.ts';
import type { ir as looseIr } from '../src/ir.ts';
import type { ir as strictIr } from '../src/ir-strict.ts';
import type { TSKindId } from '../src/kinds.ts';

const loose = await createEngine(csharp);
const strict = await createEngine(csharp, { api: 'strict' });

const name = strict.build.identifier('x');
const statement = csharp.kinds.BreakStatement;

export function takesTheValue(): unknown[] {
	return [
		loose.build.prefixUnaryExpression.operator.bang('x'),
		loose.build.prefixUnaryExpression.operator.bang(name),
		loose.build.ordering.ascending('x'),
		loose.build.block(loose.build.gotoStatement.default),
		loose.build.switchSection.default(statement, statement),
		loose.build.switchSection.default([statement]),
		loose.build.checkedStatement.checked(statement),
		loose.build.checkedStatement.checked(loose.build.block(statement)),
		strict.build.prefixUnaryExpression.operator.bang(name),
		strict.build.ordering.descending(name),
		strict.build.gotoStatement.case(name),
		strict.build.checkedStatement.unchecked(strict.build.block(statement))
	];
}

export function theLooseSurfaceTakesTheConfigToo(): unknown[] {
	return [
		loose.build.prefixUnaryExpression.operator.bang({ argument: 'x' }),
		loose.build.ordering.ascending({ expression: name }),
		loose.build.switchSection.default({ statements: [statement] }),
		loose.build.checkedStatement.checked({ block: loose.build.block(statement) })
	];
}

export function theStrictSurfaceTakesTheValueOnly(): unknown[] {
	return [
		// @ts-expect-error the form leaves one slot, so it takes the operand
		strict.build.prefixUnaryExpression.operator.bang({ argument: name }),
		// @ts-expect-error the form leaves one slot, so it takes the operand
		strict.build.ordering.ascending({ expression: name }),
		// @ts-expect-error the strict surface takes nodes
		strict.build.checkedStatement.checked({ block: strict.build.block(statement) }),
		// @ts-expect-error the strict surface takes nodes
		strict.build.switchSection.default({ statements: [] }),
		// @ts-expect-error the strict surface takes nodes
		strict.build.prefixUnaryExpression.operator.bang('x')
	];
}

export function refusals(): unknown[] {
	return [
		// @ts-expect-error the operand is required
		loose.build.prefixUnaryExpression.operator.bang(),
		// @ts-expect-error the form sets the direction
		loose.build.ordering.ascending({ expression: 'x', direction: 'descending' }),
		// @ts-expect-error the kind has no options
		loose.build.prefixUnaryExpression.operator.bang('x', 1),
		// @ts-expect-error a key the config does not declare
		loose.build.prefixUnaryExpression.operator.bang({ argument: 'x', extra: 1 })
	];
}

export type EveryFormReadsWhatItSets = [
	Expect<FormReads<typeof strictIr.ordering.ascending, 'direction', TSKindId.AscendingKeyword>>,
	Expect<FormReads<typeof looseIr.ordering.descending, 'direction', TSKindId.DescendingKeyword>>
];
