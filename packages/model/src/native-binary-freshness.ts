import type { EngineDiagnostics } from '@semmetree/types';

export type NativeProfile = NonNullable<EngineDiagnostics['buildProfile']>;

export const NATIVE_PROFILE_FLAGS: Readonly<Record<NativeProfile, readonly string[]>> = {
	release: ['--release'],
	gate: ['--profile', 'gate'],
	dev: []
};

export function linkerMapOf(copy: string): string {
	return `${copy}.map`;
}
