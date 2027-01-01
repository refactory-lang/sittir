import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { allGrammars, REPO_ROOT } from '@semmetree/codegen/grammars';
import { parseTypeCheckDiagnostics, tsrsOutput } from '../../codegen/src/typecheck.ts';
import { loadNodeModel } from '../src/validate/common.ts';

const project = mkdtempSync(join(tmpdir(), 'declaration-names-'));
afterAll(() => rmSync(project, { recursive: true, force: true }));
mkdirSync(join(project, 'node_modules/@semmetree'), { recursive: true });
const packages = ['common', 'types', ...allGrammars()];
for (const name of packages) symlinkSync(join(REPO_ROOT, 'packages', name), join(project, 'node_modules/@semmetree', name));
const dependencies = Object.fromEntries(packages.map((name) => [`@semmetree/${name}`, '*']));
writeFileSync(join(project, 'package.json'), JSON.stringify({ type: 'module', dependencies }));

/** One exported function per slot of every kind, built and parsed, each returning what the slot reads as. */
async function readsOf(grammar: string): Promise<readonly string[]> {
	const { typeNames, slotKinds } = await loadNodeModel(grammar);
	const [, byKind] = /interface BoundByKindId \{([^}]*)\}/.exec(readFileSync(join(REPO_ROOT, 'packages', grammar, 'src/types.ts'), 'utf8'))!;
	const nodes = new Set([...byKind!.matchAll(/: (\w+)\.Bound;/g)].map(([, name]) => name));
	const slots = new Set(Object.entries(slotKinds).flatMap(([kind, held]) => (nodes.has(typeNames[kind]) ? Object.keys(held).map((slot) => `${typeNames[kind]}.${slot}`) : [])));
	return [...slots].flatMap((at) => {
		const [kind, slot] = at.split('.');
		return ['Bound', 'Parsed'].map((read) => `export function ${kind}_${slot}_${read}(node: ${grammar}.${kind}.${read}) { return node.${slot}(); }`);
	});
}

function compile(name: string, skipLibCheck: boolean) {
	const compilerOptions = { strict: true, target: 'esnext', module: 'nodenext', skipLibCheck, declaration: true, emitDeclarationOnly: true, allowImportingTsExtensions: true, rootDir: '/', outDir: join(project, 'out'), types: [] };
	const config = join(project, `${name}.json`);
	writeFileSync(config, JSON.stringify({ compilerOptions, files: [`${name}.ts`] }));
	return parseTypeCheckDiagnostics(tsrsOutput(['-p', config], REPO_ROOT));
}

describe.each(allGrammars())('a project that exports a read of every slot of %s', (grammar) => {
	it('writes declarations for all of them, each type by a name its packages export', async () => {
		const reads = await readsOf(grammar);
		writeFileSync(join(project, `${grammar}.ts`), [`import ${grammar} from '@semmetree/${grammar}';`, ...reads, ''].join('\n'));
		const diagnostics = compile(grammar, true);
		const unnamed = diagnostics.map(({ head, message }) => /(?:reference to|using name) '(\w+)'/.exec(message)?.[1] ?? head);
		expect([...new Set(unnamed)].sort()).toEqual([]);
		expect(reads.length).toBeGreaterThan(80);
		expect(readFileSync(join(project, 'out', project, `${grammar}.d.ts`), 'utf8')).not.toMatch(/\): any;/);
	}, 120_000);
});

it('names recursive narrowings through the grammar namespace in inferred declarations', () => {
	const source = [
		"import rust from '@semmetree/rust';",
		"import python from '@semmetree/python';",
		"import { createEngine } from '@semmetree/common';",
		'const ir = (await createEngine(rust)).build;',
		"export const path = ir.useDeclaration({ argument: 'x' }).argument();",
		'export function expression(call: rust.CallExpression.Parsed) { return call.function(); }',
		'export function value(node: python.AssignmentUntyped.Bound) { return node.value(); }',
		'export function name(path: rust.QualifiedIdentifier.TypePath.Bound): rust.Identifier.Bound { return path.name(); }',
		'export function parsed(path: rust.QualifiedIdentifier.TypePath.Parsed): rust.Identifier.Parsed { return path.name(); }',
		''
	].join('\n');
	writeFileSync(join(project, 'narrowings.ts'), source);
	expect(compile('narrowings', false)).toEqual([]);
	const output = readFileSync(join(project, 'out', project, 'narrowings.d.ts'), 'utf8');
	expect(output).toContain('rust.QualifiedIdentifier.Path');
	expect(output).toContain('python.BareTuplePattern.PatternElements');
	expect(output).not.toMatch(/types-internal|node-surface|\bany\b/);
}, 120_000);
