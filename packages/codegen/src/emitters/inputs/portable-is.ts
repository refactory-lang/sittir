export interface GuardedKind {
	readonly kind: number;
	readonly byId: boolean;
	readonly holds: readonly string[];
	readonly fails: readonly (string | null)[];
}

export interface GuardedPath {
	readonly path: string;
	readonly namespace: boolean;
	readonly structure?: { readonly own: readonly string[]; readonly of: readonly string[] };
	readonly kinds: readonly number[];
	readonly tested: readonly GuardedKind[];
	readonly test?: string;
	readonly texts?: readonly string[];
}

export interface PortableIsEmitInput {
	readonly imports: { readonly values: string; readonly paths: string };
	readonly paths: readonly GuardedPath[];
	readonly texts: readonly (readonly [text: string, kinds: readonly number[]])[];
}
