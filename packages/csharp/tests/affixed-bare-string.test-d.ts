/**
 * Type-level pin: a slot whose only candidate is an affixed kind takes it
 * built, never as a bare string.
 *
 * Compile-time only: `pnpm --filter @semmetree/csharp type-check`.
 */

import { ir } from '../src/ir.ts';

export function aShebangDirectiveIsGivenAsItself(): void {
	ir.compilationUnit({ shebang: ir.shebangDirective('dotnet run'), statements: [] });
	// @ts-expect-error a shebang directive's content is not a value of the slot
	ir.compilationUnit({ shebang: 'dotnet run', statements: [] });
}
