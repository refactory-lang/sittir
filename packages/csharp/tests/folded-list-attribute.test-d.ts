/**
 * Type-level pins: the target of an attribute list tells the list of a file, which stands at the top, from the list of a
 * declaration, so the builder's result keeps the target it was given. A token whose slots all choose a spelling takes no text.
 *
 * Compile-time only: `pnpm --filter @semmetree/csharp type-check`.
 */

import csharp from '../src/index.ts';
import { createEngine } from '@semmetree/common';
import type { Expect } from '../../types/tests/support/coercer-is-its-seat.ts';
import type * as T from '../src/types.ts';

const { build, kinds } = await createEngine(csharp, { api: 'strict' });
const attributes = [build.attribute({ path: build.identifier('A') })] as const;

export function standsAtTheTop(): unknown[] {
	const ofModule: T.ListAttribute.Global = build.listAttribute({ target: kinds.ModuleKeyword, attributes });
	// @ts-expect-error the list of a method is no list of a file
	const ofMethod: T.ListAttribute.Global = build.listAttribute({ target: kinds.MethodKeyword, attributes });
	return [ofModule, ofMethod];
}

export type TakesNoText = Expect<string extends T.InterpolationStartQuote.Loose | T.StringLiteralEncoding.Loose ? false : true>;
