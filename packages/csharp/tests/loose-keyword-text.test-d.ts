/**
 * Type-level pins: a slot whose arms are keyword tokens admits each keyword's
 * text and refuses other text.
 *
 * Compile-time only: `pnpm --filter @sittir/csharp type-check`.
 */

import csharp from '../src/index.ts';
import { createEngine } from '@sittir/common';

const cs = await createEngine(csharp);

export function keywordTextAdmitted(): string {
	return cs.build.classDeclaration({ modifiers: ['public', 'static'], name: 'C', declarationListBody: cs.build.declarationList([]) }).$render();
}

export function otherTextRefused(): void {
	// @ts-expect-error 'pub' is not a C# modifier
	cs.build.classDeclaration({ modifiers: ['pub'], name: 'C', declarationListBody: cs.build.declarationList([]) });
}
