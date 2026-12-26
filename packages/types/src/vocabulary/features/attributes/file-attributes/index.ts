export type * from './file.ts';

import type { Attributes } from '../index.ts';

/** File attributes: an attribute on a whole file or on the package it declares. */
export interface FileAttributes extends Attributes {
	readonly 'file-attributes': true;
}
