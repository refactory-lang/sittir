/**
 * Type-level pin: a bare string reaches a slot only through an unaffixed
 * candidate. An affixed kind (`metavariable`, `shebang`) is given as itself.
 *
 * Compile-time only: `pnpm --filter @semmetree/rust type-check`.
 */

import { ir } from '../src/ir.ts';
import rust from '../src/index.ts';

export function aListTakesTheWordItsOneItemKindIsBuiltFrom(): void {
	ir.typeParameters(ir.typeParameter({ name: 'T' }), ir.typeParameter({ name: 'U' }));
	ir.typeParameters('T', 'U');
}

export function aSlotWhoseOnlyCandidateIsAffixedRefusesABareString(): void {
	ir.sourceFile({ shebang: ir.shebang('/usr/bin/env run-cargo-script'), statements: [] });
	// @ts-expect-error a shebang is given as itself
	ir.sourceFile({ shebang: '/usr/bin/env run-cargo-script', statements: [] });
	ir.tokenBindingPattern({ name: ir.metavariable('x'), fragment: rust.kinds.ExprKeyword });
	// @ts-expect-error a metavariable is given as itself
	ir.tokenBindingPattern({ name: 'x', fragment: rust.kinds.ExprKeyword });
}

export function aSlotWithAnUnaffixedCandidateKeepsTheBareString(): void {
	ir.functionItem({ name: 'f', parameters: ir.parameters(), body: ir.block({ statements: [] }) });
}
