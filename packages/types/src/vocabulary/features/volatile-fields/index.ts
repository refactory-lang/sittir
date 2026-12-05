export type * from './declaration.ts';

/** Volatile fields: a field every thread reads and writes through memory, never through a cached copy. */
export interface VolatileFields {
	readonly 'volatile-fields': true;
}
