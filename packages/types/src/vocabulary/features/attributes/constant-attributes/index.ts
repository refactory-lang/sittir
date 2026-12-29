export type * from './declaration.ts';

import type { Attributes } from '../index.ts';
import type { Constants } from '../../constants/index.ts';

/** Constant attributes: attributes on a constant. */
export interface ConstantAttributes extends Attributes, Constants {
	readonly 'constant-attributes': true;
}
