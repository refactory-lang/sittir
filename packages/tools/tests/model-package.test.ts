import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript6';
import { describe, expect, it } from 'vitest';
import { forwardedSubpaths, moduleSpecifiersOf, unforwardedExportGaps } from '../src/native-pack.ts';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const MODEL = '@semmetree/model';
const PACKAGES = join(REPO, 'packages');

interface Manifest {
	readonly private?: boolean;
	readonly dependencies?: Readonly<Record<string, string>>;
	readonly devDependencies?: Readonly<Record<string, string>>;
	readonly peerDependencies?: Readonly<Record<string, string>>;
	readonly optionalDependencies?: Readonly<Record<string, string>>;
	readonly publishConfig?: { readonly exports?: Readonly<Record<string, unknown>> };
}

const manifest = (): Manifest => JSON.parse(readFileSync(join(PACKAGES, 'model', 'package.json'), 'utf8')) as Manifest;

const sourcesUnder = (dir: string): string[] =>
	existsSync(dir)
		? readdirSync(dir, { recursive: true, encoding: 'utf8' })
				.filter((file) => file.endsWith('.ts') && !file.endsWith('.d.ts') && !file.includes('node_modules') && !file.includes('__scratch__'))
				.map((file) => join(dir, file))
		: [];

const parse = (file: string, text = readFileSync(file, 'utf8')): ts.SourceFile => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);

const modules = (): string[] =>
	readdirSync(PACKAGES).flatMap((name) => ['src', 'tests', 'scripts'].flatMap((folder) => sourcesUnder(join(PACKAGES, name, folder))));

const declaredByModel = (): ReadonlySet<string> =>
	new Set(
		sourcesUnder(join(PACKAGES, 'model', 'src')).flatMap((file) =>
			parse(file).statements.flatMap((statement) => {
				if (ts.isVariableStatement(statement)) return statement.declarationList.declarations.map((declaration) => declaration.name.getText());
				const name = (statement as ts.DeclarationStatement).name;
				return name === undefined ? [] : [name.getText()];
			})
		)
	);

const namesModel = (from: string, specifier: string): boolean =>
	specifier.startsWith(`${MODEL}/`) || (specifier.startsWith('.') && resolve(dirname(from), specifier).startsWith(join(PACKAGES, 'model', 'src')));

const namesCommon = (from: string, specifier: string): boolean =>
	specifier === '@semmetree/common' ||
	specifier.startsWith('@semmetree/common/') ||
	(specifier.startsWith('.') && resolve(dirname(from), specifier).startsWith(join(PACKAGES, 'common', 'src')));

const specifierOf = (statement: ts.ImportDeclaration | ts.ExportDeclaration): string | undefined =>
	statement.moduleSpecifier !== undefined && ts.isStringLiteral(statement.moduleSpecifier) ? statement.moduleSpecifier.text : undefined;

const namedOf = (statement: ts.ImportDeclaration): readonly ts.ImportSpecifier[] => {
	const bindings = statement.importClause?.namedBindings;
	return bindings !== undefined && ts.isNamedImports(bindings) ? bindings.elements : [];
};

function reExportsOfModel(file: string): string[] {
	const text = readFileSync(file, 'utf8');
	if (!file.startsWith(join(PACKAGES, 'model')) && !text.includes('model')) return [];
	const published = Object.keys(manifest().publishConfig?.exports ?? {});
	const forwards = (specifier: string): boolean =>
		file.startsWith(join(PACKAGES, 'common', 'src')) && published.includes(`.${specifier.slice(MODEL.length)}`);
	const imported = new Map<string, string>();
	const found: string[] = [];
	for (const statement of parse(file, text).statements) {
		if (ts.isImportDeclaration(statement)) {
			const specifier = specifierOf(statement);
			if (specifier !== undefined && namesModel(file, specifier)) for (const element of namedOf(statement)) imported.set(element.name.text, specifier);
		}
		if (!ts.isExportDeclaration(statement)) continue;
		const specifier = specifierOf(statement);
		if (specifier !== undefined) {
			if (namesModel(file, specifier) && !forwards(specifier)) found.push(specifier);
			continue;
		}
		const clause = statement.exportClause;
		if (clause === undefined || !ts.isNamedExports(clause)) continue;
		for (const element of clause.elements) {
			const source = imported.get((element.propertyName ?? element.name).text);
			if (source !== undefined && !forwards(source)) found.push(element.name.text);
		}
	}
	return found;
}

const RULE_MODEL = ['rule', 'rule-types', 'spacing', 'rule-annotations-brand'];

const GRAMMAR_ENTRIES = ['grammar.smtree.ts', 'grammar.bindings.ts'];

const namesRuleModel = (from: string, specifier: string): boolean =>
	RULE_MODEL.some((name) => specifier === `${MODEL}/${name}` || (specifier.startsWith('.') && resolve(dirname(from), specifier) === join(PACKAGES, 'model', 'src', `${name}.ts`)));

function ruleModelImportsOfGrammar(pkgDir: string): string[] {
	const seen = new Set<string>();
	const found: string[] = [];
	const visit = (file: string): void => {
		if (seen.has(file) || !existsSync(file)) return;
		seen.add(file);
		for (const specifier of moduleSpecifiersOf(readFileSync(file, 'utf8'))) {
			if (namesRuleModel(file, specifier)) found.push(`${relative(REPO, file)}: ${specifier}`);
			else if (specifier.startsWith('.') && resolve(dirname(file), specifier).startsWith(pkgDir)) visit(resolve(dirname(file), specifier));
		}
	};
	for (const entry of GRAMMAR_ENTRIES) visit(join(pkgDir, entry));
	return found;
}

describe('the scan of the packages', () => {
	it('skips the scratch directories other tests write to and clear while this one runs', () => {
		const scratch = join(PACKAGES, 'tools', 'tests', '__scratch__');
		const file = join(scratch, `model-package-${process.pid}.ts`);
		mkdirSync(scratch, { recursive: true });
		writeFileSync(file, 'export {};\n');
		try {
			expect(modules()).not.toContain(file);
		} finally {
			rmSync(file, { force: true });
		}
	});
});

describe('@semmetree/model', () => {
	it('is published and depends on @semmetree/types only', () => {
		const model = manifest();
		expect(model.private).not.toBe(true);
		expect(Object.keys(model.dependencies ?? {})).toEqual(['@semmetree/types']);
		const others = [model.devDependencies, model.peerDependencies, model.optionalDependencies].flatMap((field) => Object.keys(field ?? {}));
		expect(others.filter((name) => name.startsWith('@semmetree/'))).toEqual([]);
	});

	it('is re-exported by no module except a forward from @semmetree/common', () => {
		const found = modules().flatMap((file) => reExportsOfModel(file).map((name) => `${relative(REPO, file)}: ${name}`));
		expect(found).toEqual([]);
	});

	it('is where codegen and tools import its declarations from, never through @semmetree/common', () => {
		const declared = declaredByModel();
		expect(declared.size).toBeGreaterThan(0);
		const found = ['codegen', 'tools'].flatMap((name) =>
			['src', 'tests', 'scripts']
				.flatMap((folder) => sourcesUnder(join(PACKAGES, name, folder)))
				.flatMap((file) =>
					parse(file)
						.statements.filter(ts.isImportDeclaration)
						.filter((statement) => namesCommon(file, specifierOf(statement) ?? ''))
						.flatMap(namedOf)
						.map((element) => (element.propertyName ?? element.name).text)
						.filter((imported) => declared.has(imported))
						.map((imported) => `${relative(REPO, file)}: ${imported}`)
				)
		);
		expect(found).toEqual([]);
	});

	it('has no type that codegen-surface re-exports', () => {
		const declared = declaredByModel();
		const surface = parse(join(PACKAGES, 'tools', 'src', 'codegen-surface.ts'));
		const found: string[] = [];
		const visit = (node: ts.Node): void => {
			if (ts.isImportTypeNode(node) && node.qualifier !== undefined && declared.has(node.qualifier.getText())) found.push(node.qualifier.getText());
			ts.forEachChild(node, visit);
		};
		visit(surface);
		expect(found).toEqual([]);
	});

	it('publishes exactly the subpaths @semmetree/common forwards', () => {
		const forwarded = forwardedSubpaths(MODEL, join(PACKAGES, 'common', 'src'));
		expect(Object.keys(manifest().publishConfig?.exports ?? {}).sort()).toEqual(forwarded);
		expect(unforwardedExportGaps(['./arms', './render-body'], forwarded)).toEqual(['./render-body: published but forwarded by nothing']);
	});

	it('is the only model a grammar file, its layer file and the files they import from their own package import', () => {
		const grammars = readdirSync(PACKAGES).filter((name) => GRAMMAR_ENTRIES.some((entry) => existsSync(join(PACKAGES, name, entry))));
		expect(grammars.length).toBeGreaterThan(0);
		expect(grammars.flatMap((name) => ruleModelImportsOfGrammar(join(PACKAGES, name)))).toEqual([]);
	});

	it('names each module of the rule model however it is imported', () => {
		const from = join(PACKAGES, 'go', 'grammar.smtree.ts');
		const text = [
			"import type { A } from '@semmetree/model/rule';",
			"export type B = import('@semmetree/model/rule-types').B;",
			"const c = await import('../model/src/spacing.ts');",
			"export { d } from '@semmetree/model/rule-annotations-brand';",
			"import type { E } from '@semmetree/model/grammar-json';"
		].join('\n');
		expect(moduleSpecifiersOf(text).filter((specifier) => namesRuleModel(from, specifier))).toEqual([
			'@semmetree/model/rule',
			'@semmetree/model/rule-types',
			'../model/src/spacing.ts',
			'@semmetree/model/rule-annotations-brand'
		]);
	});

	it('reads a forward however it is written', () => {
		const text = [
			"export { a } from '@semmetree/model/a';",
			"export * from '@semmetree/model/b';",
			"export * as C from '@semmetree/model/c';",
			"export type * as D from '@semmetree/model/d';",
			"import { e } from '@semmetree/model/e';",
			"export type F = import('@semmetree/model/f').F;",
			"const g = await import('@semmetree/model/g');"
		].join('\n');
		expect(moduleSpecifiersOf(text)).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((name) => `@semmetree/model/${name}`));
	});
});
