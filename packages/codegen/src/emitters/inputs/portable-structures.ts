import type { GuardedPath } from './portable-is.ts';

export interface PortableStructuresEmitInput {
	readonly imports: { readonly values: string };
	readonly paths: readonly Pick<GuardedPath, 'path' | 'structure'>[];
	readonly unread: readonly { readonly path: string; readonly namespace: boolean }[];
}
