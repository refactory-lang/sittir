/**
 * Type-level pin: a builder whose slot the model marks non-empty takes at
 * least one child, so the empty call is refused at compile time as the
 * runtime guard refuses it.
 *
 * Compile-time only: `pnpm --filter @semmetree/python type-check`.
 */

import { ir } from '../src/ir.ts';
import { ir as strictIr } from '../src/ir-strict.ts';

export function nonEmptySlotTakesAtLeastOneChild(): void {
	void strictIr.globalStatement(ir.identifier('a'));
	// @ts-expect-error zero children are refused
	strictIr.globalStatement();
	// @ts-expect-error the setter of a non-empty slot takes at least one child too
	strictIr.globalStatement(ir.identifier('a')).$with.names();
}

export function unionTakesAtLeastTwoMembers(): void {
	const member = ir.type(ir.identifier('a'));
	void ir.unionType({ types: [member, 'b'] });
	// @ts-expect-error a union needs two members, and one wrapped member is no list
	void ir.unionType({ types: member });
	// @ts-expect-error a bare member is no list either
	void ir.unionType({ types: ir.identifier('a') });
}
