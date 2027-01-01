/**
 * Type-level pin: a slot whose only candidate is an affixed kind takes it
 * built, never as a bare string, neither its content nor its text spelled in
 * full.
 *
 * Compile-time only: `pnpm --filter @semmetree/typescript type-check`.
 */

import { ir } from '../src/ir.ts';

export function aShebangIsGivenAsItself(): void {
	ir.program({ shebang: ir.hashBangLine('/usr/bin/env node'), statements: [] });
	// @ts-expect-error a shebang's content is not a value of the slot
	ir.program({ shebang: '/usr/bin/env node', statements: [] });
	// @ts-expect-error nor is its text spelled in full
	ir.program({ shebang: '#!/usr/bin/env node', statements: [] });
}
