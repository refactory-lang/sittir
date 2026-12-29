import type { Modifier } from '../utils.ts';

declare const source: unique symbol;
declare const inherited: unique symbol;

type Payload<P, S extends keyof P> = Required<Pick<P, S>>[S];

type Mark<T, S extends string> = unknown extends T
	? T
	: T extends null | undefined
		? T
		: T & { readonly [inherited]?: { readonly [K in S]: true } };

export type BoundTo<
	S extends keyof Parent & string,
	Parent = never,
	Narrow extends Payload<Parent, S> = Payload<Parent, S>
> = [Parent] extends [never] ? { readonly [source]: S } : Mark<Narrow, S>;

export type Declared<T> = T | BoundTo<string>;

declare const anonymous: unique symbol;
declare const receiver: unique symbol;

export namespace Name {
	export type Anonymous = typeof anonymous;
	export type Receiver = typeof receiver;
}

declare const hasIdentifier: unique symbol;

export type SuppliesName<T> = T extends unknown ? (typeof hasIdentifier extends keyof T ? true : false) : never;

export interface Named<T = unknown> {
	readonly [hasIdentifier]?: true;
	readonly name?: T;
}

type RequiredName<T> = Named<T> & { readonly name: T };

export namespace Declaration {
	export type Named<T = unknown> = RequiredName<T>;
}

export interface HasModule<T = unknown> {
	readonly module?: T;
}

export interface HasResult<T> {
	readonly result?: Declared<T>;
}

export interface HasGenericTarget<T> {
	readonly genericTarget?: Declared<T>;
}

export namespace NameForm {
	export interface Named<T> extends Declaration.Named<T> {}
	export interface Computed<T> {
		readonly name: T;
	}
	export interface Literal<T> {
		readonly name: T;
	}
	export interface Destructured<T> {
		readonly name: T;
	}
	export interface Blank {
		readonly name: '_';
	}
}

export interface HasNameForm<F> {
	readonly nameForm?: Modifier<F>;
}
