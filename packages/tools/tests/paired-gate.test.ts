import { describe, expect, it } from 'vitest';
import { gateVersions, parseVersion, type BuildPath, type GateChecks, type Version } from '../src/profile/paired-gate.ts';

const BUILD_PATH: BuildPath = { profile: 'release', keptUnstrippedCopy: false, config: {} };

const passing: GateChecks = {
	staleBuilds: () => [],
	freshness: () => ({ fresh: true, reason: 'built from the current native inputs (release)' }),
	onePath: () => BUILD_PATH
};

const versions: readonly Version[] = [
	{ name: 'master', tree: '/t/master', storage: 'object' },
	{ name: 'feature', tree: '/t/feature', storage: 'object' },
	{ name: 'feature-arena', tree: '/t/feature', storage: 'arena' }
];

describe('a version', () => {
	it('names a tree and a node storage, object unless named', () => {
		expect(parseVersion('feature=/t/a@arena')).toEqual({ name: 'feature', tree: '/t/a', storage: 'arena' });
		expect(parseVersion('m=/t/b').storage).toBe('object');
	});

	it('refuses anything else', () => {
		for (const spec of ['nope', '=/t/a', 'a=', 'a=/t/a@heap', 'a=/t/a@arena@object'])
			expect(() => parseVersion(spec)).toThrow('name=<tree>');
	});
});

describe('the gate', () => {
	it('passes fresh trees built alike, checking each tree once, and gives the build path they agree on', async () => {
		const seen: string[] = [];
		expect(await gateVersions(versions, ['rust'], 'release', { ...passing, staleBuilds: (tree) => (seen.push(tree), []) })).toEqual(BUILD_PATH);
		expect(seen).toEqual(['/t/master', '/t/feature']);
	});

	it('refuses a tree with stale TypeScript builds, naming it', async () => {
		await expect(
			gateVersions(versions, ['rust'], 'release', { ...passing, staleBuilds: (tree) => (tree === '/t/feature' ? ['packages/common/tsconfig.build.json'] : []) })
		).rejects.toThrow('feature: stale TypeScript builds: packages/common/tsconfig.build.json');
	});

	it('refuses a stale or differently configured addon, naming the version and grammar', async () => {
		await expect(
			gateVersions(versions, ['python', 'rust'], 'release', {
				...passing,
				freshness: (tree, grammar) =>
					tree === '/t/master' && grammar === 'rust' ? { fresh: false, reason: 'RUSTFLAGS changed since the build' } : { fresh: true, reason: '' }
			})
		).rejects.toThrow('master: rust: RUSTFLAGS changed since the build');
	});

	it('refuses trees built on different build paths', async () => {
		await expect(
			gateVersions(versions, ['rust'], 'release', {
				...passing,
				onePath: () => {
					throw new Error('the trees were built on 2 build paths');
				}
			})
		).rejects.toThrow('2 build paths');
	});

	it('checks freshness before the build path, and stale TypeScript before either', async () => {
		const order: string[] = [];
		await gateVersions(versions.slice(0, 1), ['rust'], 'release', {
			staleBuilds: () => (order.push('stale'), []),
			freshness: () => (order.push('fresh'), { fresh: true, reason: '' }),
			onePath: () => (order.push('path'), BUILD_PATH)
		});
		expect(order).toEqual(['stale', 'fresh', 'path']);
	});
});
