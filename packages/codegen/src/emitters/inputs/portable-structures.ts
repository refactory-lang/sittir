import type { GuardedPath } from './portable-is.ts';

export interface PortableStructuresEmitInput {
	readonly imports: { readonly values: string };
	readonly paths: readonly Pick<GuardedPath, 'path' | 'structure'>[];
}
