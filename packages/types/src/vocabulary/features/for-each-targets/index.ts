export type * from './statement.ts';

/** For-each targets: the target a `for … in` loop binds each item to, and the iterable it walks. */
export interface ForEachTargets {
	readonly 'for-each-targets': true;
}
