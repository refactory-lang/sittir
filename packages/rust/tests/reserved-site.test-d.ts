/**
 * Type-level pins: a node's setter refuses a word whose literal text its slot refuses, also where the slot's input
 * hint names a node type rather than the config; a word the slot admits, or whose text is only known at run time, is
 * accepted.
 *
 * Compile-time only: `pnpm --filter @semmetree/rust type-check`.
 */

import type * as T from '../src/types.ts';
import language from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const strict = await createEngine(language, { api: 'strict' });

declare const parsed: T.UseWildcardGroup.Parsed;

export function aSetterRefusesItsSlotsWord(): void {
	// @ts-expect-error 'crate' is a slot's keyword at UseWildcardGroup.path
	parsed.$with.path(strict.build.identifier('crate'));
}

export function aSetterAdmitsOtherWords(text: string): readonly unknown[] {
	return [parsed.$with.path(strict.build.identifier('items')), parsed.$with.path(strict.build.identifier(text))];
}
