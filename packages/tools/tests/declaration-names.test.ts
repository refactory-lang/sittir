import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { allGrammars, REPO_ROOT } from '@sittir/codegen/grammars';
import { parseTypeCheckDiagnostics, tsrsOutput } from '../../codegen/src/typecheck.ts';
import { loadNodeModel } from '../src/validate/common.ts';

/** The types a read has that its package doesn't export, so that a project's declaration file can't name them. */
const UNNAMED: Readonly<Record<string, readonly string[]>> = {
	python: ['CasePatternList', 'Lambda', 'ListSplatPattern', 'NarrowedReads', 'PatternList', 'SplatPatternDictionary', 'SplatPatternList'],
	rust: [
		'NarrowedReads',
		'ScopedIdentifier',
		'ScopedTypeIdentifier',
		'ScopedTypeIdentifierInExpressionPosition',
		'TokenTreeBrace',
		'TokenTreeBracket',
		'TokenTreeParen',
		'TokenTreePatternBrace',
		'TokenTreePatternBracket',
		'TokenTreePatternParen'
	]
};

const project = mkdtempSync(join(tmpdir(), 'declaration-names-'));
afterAll(() => rmSync(project, { recursive: true, force: true }));
mkdirSync(join(project, 'node_modules/@sittir'), { recursive: true });
for (const name of ['common', 'types', ...allGrammars()]) symlinkSync(join(REPO_ROOT, 'packages', name), join(project, 'node_modules/@sittir', name));
writeFileSync(join(project, 'package.json'), '{"type":"module"}');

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

describe.each(allGrammars())('a project that exports a read of every slot of %s', (grammar) => {
	it('writes declarations for all of them, but for the types listed', async () => {
		const reads = await readsOf(grammar);
		writeFileSync(join(project, `${grammar}.ts`), [`import ${grammar} from '@sittir/${grammar}';`, "import type {} from '@sittir/types';", ...reads, ''].join('\n'));
		const compilerOptions = { strict: true, target: 'esnext', module: 'nodenext', skipLibCheck: true, declaration: true, emitDeclarationOnly: true, allowImportingTsExtensions: true, rootDir: '/', outDir: join(project, 'out'), types: [] };
		writeFileSync(join(project, `${grammar}.json`), JSON.stringify({ compilerOptions, files: [`${grammar}.ts`] }));
		const diagnostics = parseTypeCheckDiagnostics(tsrsOutput(['-p', join(project, `${grammar}.json`)], REPO_ROOT));
		const unnamed = diagnostics.map(({ head, message }) => /(?:reference to|using name) '(\w+)'/.exec(message)?.[1] ?? head);
		expect([...new Set(unnamed)].sort()).toEqual(UNNAMED[grammar] ?? []);
		expect(reads.length).toBeGreaterThan(80);
		if (diagnostics.length === 0) expect(readFileSync(join(project, 'out', project, `${grammar}.d.ts`), 'utf8')).not.toMatch(/\): any;/);
	}, 120_000);
});
