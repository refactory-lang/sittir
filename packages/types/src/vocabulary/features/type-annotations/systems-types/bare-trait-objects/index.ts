export type * from './type.ts';

import type { SystemsTypes } from '../index.ts';

/** Bare trait objects: a trait object written without `dyn`, as rustc still parses it. */
export interface BareTraitObjects extends SystemsTypes {
	readonly 'bare-trait-objects': true;
}
