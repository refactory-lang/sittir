import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT } from '../../grammars.ts';
import { explainFiles, pinnedTypeEscapes } from '../pinned-types.ts';

function project(admitted = 'export type Table = { readonly paths: number };\n', pinnedSource = 'export declare const pinned: number;\n'): { readonly checkout: string; readonly sibling: string; readonly pinned: string } {
	const top = realpathSync(mkdtempSync(join(tmpdir(), 'semmetree-pinned-types-')));
	const checkout = join(top, 'checkout');
	const sibling = join(top, 'sibling');
	const pinned = join(top, 'pinned');
	const file = (path: string, text: string): void => {
		mkdirSync(dirname(path), { recursive: true });
		writeFileSync(path, text);
	};
	file(join(pinned, 'packages', 'pinned', 'package.json'), JSON.stringify({ name: '@semmetree/pinned' }));
	file(join(pinned, 'packages', 'pinned', 'index.d.ts'), pinnedSource);
	file(join(sibling, 'packages', 'common', 'package.json'), JSON.stringify({ name: '@semmetree/common', types: './index.d.ts' }));
	file(join(sibling, 'packages', 'common', 'index.d.ts'), 'export declare const common: number;\n');
	mkdirSync(join(sibling, 'node_modules', '@semmetree'), { recursive: true });
	symlinkSync(join(sibling, 'packages', 'common'), join(sibling, 'node_modules', '@semmetree', 'common'));
	file(join(checkout, 'packages', 'codegen', 'package.json'), JSON.stringify({ name: '@semmetree/codegen' }));
	file(join(checkout, 'packages', 'other', 'package.json'), JSON.stringify({ name: '@semmetree/other' }));
	file(join(checkout, 'packages', 'codegen', 'node_modules', '@semmetree', 'nested', 'package.json'), JSON.stringify({ name: '@semmetree/nested' }));
	file(join(checkout, 'packages', 'codegen', 'node_modules', '@semmetree', 'nested', 'index.d.ts'), 'export declare const nested: number;\n');
	file(join(checkout, 'node_modules', 'third', 'package.json'), JSON.stringify({ name: 'third', types: './index.d.ts' }));
	file(join(checkout, 'node_modules', 'third', 'index.d.ts'), 'export declare const third: number;\n');
	file(join(checkout, 'packages', 'live', 'package.json'), JSON.stringify({ name: '@semmetree/live', types: './index.d.ts', exports: { '.': { types: './index.d.ts' } } }));
	file(join(checkout, 'packages', 'live', 'index.d.ts'), 'export declare const live: number;\n');
	file(join(checkout, 'packages', 'live', 'ref.d.ts'), 'declare const referenced: number;\n');
	file(join(checkout, 'packages', 'live', 'root.d.ts'), 'declare const rooted: number;\n');
	file(join(checkout, 'packages', 'other', 'other.ts'), 'export const other = 1;\n');
	file(join(checkout, 'packages', 'types', 'package.json'), JSON.stringify({ name: '@semmetree/types' }));
	file(join(checkout, 'packages', 'types', 'src', 'query-plan.ts'), admitted);
	file(join(checkout, 'packages', 'types', 'src', 'query.ts'), 'export type Query = number;\n');
	file(join(checkout, 'packages', 'codegen', 'helper.ts'), 'export const helper = 1;\n');
	file(join(checkout, 'packages', 'model', 'package.json'), JSON.stringify({ name: '@semmetree/model', exports: { './render-body': './src/render-body.ts' } }));
	file(join(checkout, 'packages', 'model', 'src', 'render-body.ts'), "import { arm } from './join-arm.ts';\nexport const body = arm;\n");
	file(join(checkout, 'packages', 'model', 'src', 'join-arm.ts'), 'export const arm = 1;\n');
	file(
		join(checkout, 'packages', 'codegen', 'emit', 'main.ts'),
		[
			'/// <reference path="../../live/ref.d.ts" />',
			"import { pinned } from '@semmetree/pinned';",
			"import { live } from '@semmetree/live';",
			'import { helper } from "../helper.ts";',
			"import { other } from '../../other/other.ts';",
			"import { common } from '../../../../sibling/packages/common/index.ts';",
			"import { third } from 'third';",
			"import { nested } from '../node_modules/@semmetree/nested/index.d.ts';",
			"import type { Table } from '../../types/src/query-plan.ts';",
			"import type { Query } from '../../types/src/query.ts';",
			"import { body } from '@semmetree/model/render-body';",
			'export type Input = [Table, Query];',
			'export const sum = pinned + live + helper + other + common + third + nested + referenced + rooted + body;',
			''
		].join('\n')
	);
	mkdirSync(join(checkout, 'node_modules', '@semmetree'), { recursive: true });
	symlinkSync(join(checkout, 'packages', 'live'), join(checkout, 'node_modules', '@semmetree', 'live'));
	symlinkSync(join(checkout, 'packages', 'model'), join(checkout, 'node_modules', '@semmetree', 'model'));
	file(
		join(checkout, 'tsconfig.json'),
		JSON.stringify({
			compilerOptions: {
				module: 'nodenext',
				moduleResolution: 'nodenext',
				noEmit: true,
				allowImportingTsExtensions: true,
				types: ['@semmetree/live', 'common'],
				typeRoots: [join(checkout, 'node_modules'), join(sibling, 'node_modules', '@semmetree')],
				paths: { '@semmetree/pinned': [join(pinned, 'packages', 'pinned', 'index.d.ts')] }
			},
			include: ['packages/codegen/emit'],
			files: ['packages/live/root.d.ts']
		})
	);
	return { checkout, sibling, pinned };
}

describe('the pinned build\'s type boundary', () => {
	it('names every live package file in the program, however it got there, and only those', () => {
		const { checkout, sibling, pinned } = project();
		const cwd = process.cwd();
		const escapes = pinnedTypeEscapes(explainFiles(join(checkout, 'tsconfig.json'), cwd), { cwd, checkout, pinned });
		expect(escapes.map(({ file }) => file).sort()).toEqual(
			[
				join(checkout, 'packages', 'live', 'index.d.ts'),
				join(checkout, 'packages', 'live', 'ref.d.ts'),
				join(checkout, 'packages', 'live', 'root.d.ts'),
				join(checkout, 'packages', 'other', 'other.ts'),
				join(checkout, 'packages', 'types', 'src', 'query.ts'),
				join(sibling, 'packages', 'common', 'index.d.ts'),
				join(checkout, 'packages', 'codegen', 'node_modules', '@semmetree', 'nested', 'index.d.ts')
			].sort()
		);
		const reasons = escapes.map(({ reason }) => reason).join('\n');
		expect(reasons).toMatch(/Referenced via/);
		expect(reasons).toMatch(/files' list/);
		expect(reasons).not.toMatch(/helper/);
	});

	it('reads the model package from the workspace, by its specifier and by its own relative imports', () => {
		const { checkout, pinned } = project();
		const cwd = process.cwd();
		const files = pinnedTypeEscapes(explainFiles(join(checkout, 'tsconfig.json'), cwd), { cwd, checkout, pinned }).map(({ file }) => file);
		expect(files.filter((file) => file.startsWith(join(checkout, 'packages', 'model')))).toEqual([]);
		expect(files).toContain(join(checkout, 'packages', 'live', 'index.d.ts'));
	});

	it('treats a workspace model file a pinned file imports as an escape', () => {
		const { checkout, pinned } = project(undefined, "import type { body } from '@semmetree/model/render-body';\nexport declare const pinned: typeof body;\n");
		mkdirSync(join(pinned, 'node_modules', '@semmetree'), { recursive: true });
		symlinkSync(join(checkout, 'packages', 'model'), join(pinned, 'node_modules', '@semmetree', 'model'));
		const cwd = process.cwd();
		const escapes = pinnedTypeEscapes(explainFiles(join(checkout, 'tsconfig.json'), cwd), { cwd, checkout, pinned });
		const model = escapes.find(({ file }) => file === join(checkout, 'packages', 'model', 'src', 'render-body.ts'));
		expect(model?.reason).toMatch(/from file .*pinned/);
	});

	it('treats an admitted input declaration a pinned file imports as an escape', () => {
		const { checkout, pinned } = project(undefined, "import type { Table } from '../../../checkout/packages/types/src/query-plan.ts';\nexport declare const pinned: Table;\n");
		const cwd = process.cwd();
		const escapes = pinnedTypeEscapes(explainFiles(join(checkout, 'tsconfig.json'), cwd), { cwd, checkout, pinned });
		const input = escapes.find(({ file }) => file === join(checkout, 'packages', 'types', 'src', 'query-plan.ts'));
		expect(input?.reason).toMatch(/from file .*pinned/);
	});

	it('admits the workspace build table declarations the emitter reads, by a relative import', () => {
		const { checkout, pinned } = project();
		const cwd = process.cwd();
		const files = pinnedTypeEscapes(explainFiles(join(checkout, 'tsconfig.json'), cwd), { cwd, checkout, pinned }).map(({ file }) => file);
		expect(files).not.toContain(join(checkout, 'packages', 'types', 'src', 'query-plan.ts'));
		expect(files).toContain(join(checkout, 'packages', 'types', 'src', 'query.ts'));
	});

	it.each([
		["import type { Query } from './query.ts';\nexport type Table = { readonly paths: Query };\n"],
		["export type * from './query.ts';\nexport type Table = { readonly paths: number };\n"]
	])('stops admitting the build table declarations once they import anything: %s', (admitted) => {
		const { checkout, pinned } = project(admitted);
		const cwd = process.cwd();
		const escapes = pinnedTypeEscapes(explainFiles(join(checkout, 'tsconfig.json'), cwd), { cwd, checkout, pinned });
		const input = escapes.find(({ file }) => file === join(checkout, 'packages', 'types', 'src', 'query-plan.ts'));
		expect(input?.reason).toMatch(/imports nothing/);
	});

	it('types no emitter input from the pinned build: a name the admitted declarations hold is imported by their subpath', () => {
		const declared = new Set([...readFileSync(join(REPO_ROOT, 'packages', 'types', 'src', 'query-plan.ts'), 'utf8').matchAll(/^export (?:interface|type) (\w+)/gm)].map((match) => match[1]!));
		const emitters = join(REPO_ROOT, 'packages', 'codegen', 'src', 'emitters');
		const files = ['inputs', 'pinned'].flatMap((dir) => readdirSync(join(emitters, dir)).filter((name) => name.endsWith('.ts')).map((name) => join(emitters, dir, name)));
		const fromPin = files.flatMap((file) =>
			[...readFileSync(file, 'utf8').matchAll(/import (?:type )?\{([^}]*)\} from '@semmetree\/types';/g)].flatMap((match) =>
				match[1]!.split(',').map((name) => name.trim().split(/\s+as\s+/)[0]!).filter((name) => declared.has(name)).map((name) => `${file}: ${name}`)
			)
		);
		expect(fromPin).toEqual([]);
	});
});
