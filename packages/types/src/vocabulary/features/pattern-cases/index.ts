export type * from './clause.ts';
export type * from './pattern.ts';

/** Pattern cases: a branch taken when its value matches a pattern and its guard holds. */
export interface PatternCases {
	readonly 'pattern-cases': true;
}
