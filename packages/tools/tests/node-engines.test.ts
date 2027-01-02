import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from '@semmetree/codegen/grammars';
import { BUN_ENGINES, NODE_ENGINES } from '@semmetree/model/grammars';
import { grammarPackageFiles } from '../src/bootstrap/templates.ts';

const manifestPaths = [
	'package.json',
	...['packages', 'rust/crates']
		.flatMap((dir) => readdirSync(join(REPO_ROOT, dir), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => join(dir, entry.name, 'package.json')))
		.filter((path) => readdirSync(join(REPO_ROOT, path, '..')).includes('package.json'))
];

const enginesOf = (json: string): unknown => (JSON.parse(json) as { engines?: unknown }).engines;
const floors = { bun: BUN_ENGINES, node: NODE_ENGINES };

describe('every package declares the one floor of each runtime', () => {
	it.each(manifestPaths)('%s', (path) => {
		expect(enginesOf(readFileSync(join(REPO_ROOT, path), 'utf8'))).toMatchObject(floors);
	});

	it('a bootstrapped grammar package declares it', () => {
		const manifest = grammarPackageFiles({ name: 'sample', Name: 'Sample', upstreamDependency: 'tree-sitter-sample', upstreamRange: '^0.1.0' }).find((file) => file.path === 'package.json')!;
		expect(enginesOf(manifest.contents)).toEqual(floors);
	});
});
