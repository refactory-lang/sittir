/**
 * Type-level pins: a slot that admits an enum refuses a string literal equal to one of the enum's member texts, and
 * takes the member's kind id; a name that is no member text, and a `string` variable, pass.
 *
 * Compile-time only: `pnpm --filter @sittir/typescript type-check`.
 */

import typescript from '../src/index.ts';
import { createEngine } from '@sittir/common';

const ts = await createEngine(typescript);

export function memberKindIdAdmitted(): unknown {
	return ts.build.typeAnnotation(ts.kinds.StringKeyword);
}

export function memberTextRefused(): void {
	// @ts-expect-error 'string' is the text of a member of predefined_type: pass the kind id
	ts.build.typeAnnotation('string');
}

export function otherNameAdmitted(): unknown {
	return ts.build.typeAnnotation('Shape');
}

export function stringVariableAdmitted(name: string): unknown {
	return ts.build.typeAnnotation(name);
}
