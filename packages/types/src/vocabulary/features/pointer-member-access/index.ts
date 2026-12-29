export type * from './expression.ts';

/** Pointer member access: a member read through a pointer. */
export interface PointerMemberAccess {
	readonly 'pointer-member-access': true;
}
