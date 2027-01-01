/**
 * Type-level pins: a template literal type's bare text builds template characters, so a text that spells a predefined
 * type stays admitted.
 *
 * Compile-time only: `pnpm --filter @semmetree/typescript type-check`.
 */

import typescript from '../src/index.ts';
import { createEngine } from '@semmetree/common';

const ts = await createEngine(typescript);

export function templateTextAdmitted(): unknown {
	return [
		ts.build.templateLiteralType('number'),
		ts.build.templateLiteralType(['number']),
		ts.build.templateLiteralType({ elements: ['number'] })
	];
}
