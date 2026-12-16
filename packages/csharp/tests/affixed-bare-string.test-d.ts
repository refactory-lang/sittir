/**
 * Type-level pin: a slot whose only candidate is an affixed kind takes it
 * built, never as a bare string.
 *
 * Compile-time only: `pnpm --filter @sittir/csharp type-check`.
 */

import { ir } from '../src/ir.ts';

export function aShebangDirectiveIsGivenAsItself(): void {
	ir.compilationUnit({ shebangDirective: ir.shebangDirective('dotnet run'), topLevelItems: [] });
	// @ts-expect-error a shebang directive's content is not a value of the slot
	ir.compilationUnit({ shebangDirective: 'dotnet run', topLevelItems: [] });
}
