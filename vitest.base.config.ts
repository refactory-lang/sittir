import { engineGuard } from './vitest.engine-guard.config.ts';

export const sharedTest = {
	...engineGuard,
	testTimeout: 30_000,
	hookTimeout: 30_000
};
