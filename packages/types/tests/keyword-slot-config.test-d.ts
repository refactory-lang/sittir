/**
 * Type-level tests for keyword-presence slots (kind enum, boolean
 * keyword) in `ConfigOf`: a required key rejects undefined, an optional key
 * accepts it.
 *
 * Run with: pnpm --filter @semmetree/types type-check
 */

import type { BooleanKeyword, ConfigOf, KindEnum } from '../src/index.ts';

type Op = KindEnum<'+' | '-', 1 | 2>;
type Async = BooleanKeyword<'async'>;

interface Required3 {
	readonly $type: 1;
	readonly _op: Op;
	readonly _async: Async;
	readonly __slotNames__?: { readonly _op: 'op'; readonly _async: 'async' };
}
type RequiredConfig = ConfigOf<Required3>;

export const requiredFull: RequiredConfig = { op: 1, async: true };

// @ts-expect-error a required kind-enum key rejects undefined.
export const requiredOpUndefined: RequiredConfig = { op: undefined, async: true };

export const requiredAsyncUndefined: RequiredConfig = { op: 1, async: undefined };

export const requiredAsyncOmitted: RequiredConfig = { op: 1 };

// @ts-expect-error a required kind-enum key cannot be omitted.
export const requiredOpOmitted: RequiredConfig = { async: true };

interface Optional3 {
	readonly $type: 1;
	readonly _op?: Op;
	readonly _async?: Async;
	readonly __slotNames__?: { readonly _op: 'op'; readonly _async: 'async' };
}
type OptionalConfig = ConfigOf<Optional3>;

export const optionalOmitted: OptionalConfig = {};
export const optionalUndefined: OptionalConfig = { op: undefined, async: undefined };

// @ts-expect-error a strict kind-enum slot takes kind ids, not the text of a kind.
export const opTextRejected: RequiredConfig = { op: '+', async: true };

// @ts-expect-error a strict boolean-keyword slot takes a boolean, not the keyword's text.
export const asyncTextRejected: RequiredConfig = { op: 1, async: 'async' };
