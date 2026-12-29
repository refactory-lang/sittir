export type * from './clause.ts';
export type * from './declaration.ts';

import type { MemberOverrides } from '../methods/classes/explicit-overrides/member-overrides/index.ts';
import type { StaticMembers } from '../methods/classes/static-members/index.ts';
import type { ReadonlyMembers } from '../readonly-members/index.ts';
import type { FieldSignatures } from '../interfaces/field-signatures/index.ts';

/** TypeScript's declarations: construct signatures, parameters that declare a field, modifiers on a field's signature, and the `implements` clause. */
export interface TypeScriptDeclarations extends MemberOverrides, StaticMembers, ReadonlyMembers, FieldSignatures {
	readonly 'typescript-declarations': true;
}
