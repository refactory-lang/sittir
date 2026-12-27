export type * from './access-level.ts';
export type * from './declaration.ts';

/** Visibility: an access level on a declaration. */
export interface Visibility {
	readonly visibility: true;
}
