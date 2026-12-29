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

export interface Named<T = unknown> {
	readonly name?: T;
}

type RequiredName<T> = Required<Named<T>>;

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
