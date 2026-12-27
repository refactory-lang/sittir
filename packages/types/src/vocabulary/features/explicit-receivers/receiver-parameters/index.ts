export type * from './declaration.ts';

import type { ExplicitReceivers } from '../index.ts';

/** Receiver parameters: a kind of parameter of its own declares the receiver, as Java's `Outer this` and Rust's `&self` do. */
export interface ReceiverParameters extends ExplicitReceivers {
	readonly 'receiver-parameters': true;
}
