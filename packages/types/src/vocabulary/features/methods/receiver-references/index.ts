export type * from './identifier.ts';

import type { Methods } from '../index.ts';

/** Receiver references: a fixed word names the value a method was called on. */
export interface ReceiverReferences extends Methods {
	readonly 'receiver-references': true;
}
