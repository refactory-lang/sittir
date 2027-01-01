/**
 * Type-level pins: a slot that holds a list of keywords admits each keyword's
 * kind id and its word, and refuses any other word.
 *
 * Compile-time only: `pnpm --filter @semmetree/csharp type-check`.
 */

import csharp from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const cs = await createEngine(csharp);

export function memberKindIdsAdmitted(): string {
	return cs.build.classDeclaration({ modifiers: [csharp.kinds.PublicKeyword, csharp.kinds.StaticKeyword], name: 'C', members: cs.build.declarationList([]) }).$render();
}

export function wordsAdmitted(): void {
	cs.build.classDeclaration({ modifiers: ['public', 'static'], name: 'C', members: cs.build.declarationList([]) });
	// @ts-expect-error `class` is no modifier
	cs.build.classDeclaration({ modifiers: ['public', 'class'], name: 'C', members: cs.build.declarationList([]) });
}
