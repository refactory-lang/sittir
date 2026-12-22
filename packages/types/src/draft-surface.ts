import type { ArgsOf } from './index.ts';
import type { HoldsSource, HoldsTree, Seat } from './node-surface.ts';

declare const DraftMember: unique symbol;

/**
 * What a builder of a callback's `build` returns: a construction of the kind that is no node yet. It goes wherever
 * that callback's draft or builders take a node of the kind, any number of times, and each place gets its own. It has
 * no members, no engine's own builder takes it, and nothing can be read from it once the callback ends.
 *
 * @typeParam Kind - the kind's id.
 */
export interface DraftNode<Kind extends number = number> {
	readonly [DraftMember]: Kind;
}

type DraftOf<R> = R extends { readonly $type: infer Kind extends number } ? DraftNode<Kind> : R;

type WithDrafts<V> = V extends HoldsSource | HoldsTree
	? V | DraftOf<V>
	: V extends readonly unknown[]
		? { [I in keyof V]: WithDrafts<V[I]> }
		: V extends object
			? { [K in keyof V]: WithDrafts<V[K]> }
			: V;

type TextSeat<F extends (...args: never[]) => unknown> = <const A extends readonly [text: string]>(
	...args: A & (F extends (...args: A) => unknown ? unknown : never)
) => DraftOf<ReturnType<F>>;

type DraftSeat<F extends (...args: never[]) => unknown> = [ArgsOf<F>] extends [readonly [text: string]]
	? TextSeat<F>
	: Seat<Extract<WithDrafts<ArgsOf<F>>, readonly unknown[]>, DraftOf<ReturnType<F>>>;

/**
 * A builder namespace as a callback's `build` offers it: the same builders at the same paths, each taking what it takes
 * from the engine, with a {@link DraftNode} of a kind also wherever it takes a node of that kind, and returning a
 * draft node of its kind.
 *
 * @typeParam B - the engine's builder namespace.
 */
export type DraftBuilders<B> = B extends (...args: never[]) => unknown
	? DraftSeat<B> & { readonly [K in keyof B]: DraftBuilders<B[K]> }
	: B extends object
		? { readonly [K in keyof B]: DraftBuilders<B[K]> }
		: B;
