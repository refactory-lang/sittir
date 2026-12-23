/**
 * Type-level pins: a slot whose arms are enum members admits each member's
 * kind id and refuses its spelling.
 *
 * Compile-time only: `pnpm --filter @sittir/csharp type-check`.
 */

import csharp from '../src/index.ts';
import { createEngine } from '@sittir/common';

const cs = await createEngine(csharp);

export function memberKindIdsAdmitted(): string {
	return cs.build.classDeclaration({ modifiers: [csharp.kinds.PublicKeyword, csharp.kinds.StaticKeyword], name: 'C', declarationListBody: cs.build.declarationList([]) }).$render();
}

export function memberSpellingsRefused(): void {
	// @ts-expect-error a modifier is given by its kind id, not its spelling
	cs.build.classDeclaration({ modifiers: ['public', 'static'], name: 'C', declarationListBody: cs.build.declarationList([]) });
}
