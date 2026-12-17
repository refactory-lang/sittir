/**
 * Type-level pin: a slot whose candidates are all affixed kinds takes no bare
 * string. A text block's escape is given as itself.
 *
 * Compile-time only: `pnpm --filter @sittir/java type-check`.
 */

import { ir } from '../src/ir.ts';

export function anEscapeIsGivenAsItself(): void {
	ir.multilineStringLiteralArm1(ir.escapeSequenceText('q'));
	// @ts-expect-error no candidate of the content is built from a bare string
	ir.multilineStringLiteralArm1('q');
	// @ts-expect-error nor from a bare string in its config
	ir.multilineStringLiteralArm1({ content: 'q' });
}
