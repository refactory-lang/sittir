import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import ts from 'typescript6';

type Declarations = Map<string, { readonly file: string; readonly text: string }[]>;

const printer = ts.createPrinter({ removeComments: true });

function sourcesOf(root: string): Map<string, string> {
	const sources = new Map<string, string>();
	for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
		const path = join(entry.parentPath, entry.name);
		if (entry.isFile() && path.endsWith('.ts') && !path.includes('node_modules')) {
			sources.set(relative(root, path), readFileSync(path, 'utf-8'));
		}
	}
	return sources;
}

function nameOf(statement: ts.Statement): string | undefined {
	if (ts.isVariableStatement(statement)) return statement.declarationList.declarations.map((d) => d.name.getText()).join(',');
	if (
		ts.isFunctionDeclaration(statement) ||
		ts.isInterfaceDeclaration(statement) ||
		ts.isTypeAliasDeclaration(statement) ||
		ts.isClassDeclaration(statement) ||
		ts.isEnumDeclaration(statement)
	) {
		return statement.name?.text;
	}
	return undefined;
}

function exported(statement: ts.Statement): boolean {
	return ts.canHaveModifiers(statement) && (ts.getModifiers(statement) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
}

function declarationsOf(sources: ReadonlyMap<string, string>): Declarations {
	const declarations: Declarations = new Map();
	for (const [file, source] of sources) {
		const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
		for (const statement of tree.statements) {
			const name = exported(statement) ? nameOf(statement) : undefined;
			if (name === undefined) continue;
			const text = printer.printNode(ts.EmitHint.Unspecified, statement, tree);
			declarations.set(name, [...(declarations.get(name) ?? []), { file, text }]);
		}
	}
	return declarations;
}

function changedLines(before: string, after: string): string[] {
	const only = (a: string, b: string, mark: string): string[] => {
		const left = new Map<string, number>();
		for (const line of b.split('\n')) left.set(line, (left.get(line) ?? 0) + 1);
		return a.split('\n').flatMap((line) => {
			const count = left.get(line) ?? 0;
			if (count === 0) return [`${mark}${line}`];
			left.set(line, count - 1);
			return [];
		});
	};
	return [...only(before, after, '-'), ...only(after, before, '+')];
}

function main(argv: readonly string[]): void {
	const [baseRoot, headRoot] = argv.map((path) => resolve(path));
	if (baseRoot === undefined || headRoot === undefined) throw new Error('usage: declaration-moves <base tree> <head tree>');
	const base = sourcesOf(baseRoot);
	const head = sourcesOf(headRoot);
	const differing = [...new Set([...base.keys(), ...head.keys()])].filter((file) => base.get(file) !== head.get(file)).sort();
	const pick = (sources: ReadonlyMap<string, string>): Map<string, string> =>
		new Map(differing.flatMap((file) => (sources.has(file) ? [[file, sources.get(file)!] as const] : [])));
	const before = declarationsOf(pick(base));
	const after = declarationsOf(pick(head));

	console.log(`differing files:\n${differing.map((file) => `  ${file}`).join('\n')}`);
	for (const name of [...new Set([...before.keys(), ...after.keys()])].sort()) {
		const from = before.get(name) ?? [];
		const to = after.get(name) ?? [];
		const places = `${from.map((d) => d.file).join(' ') || '(none)'} -> ${to.map((d) => d.file).join(' ') || '(none)'}`;
		const same = from.length === to.length && from.every((d, i) => d.text === to[i]!.text);
		console.log(`${same ? 'text-identical' : 'DIFF'}\t${name}\t${places}`);
		if (!same && from.length === 1 && to.length === 1) {
			for (const line of changedLines(from[0]!.text, to[0]!.text)) console.log(`\t${line}`);
		}
	}
}

main(process.argv.slice(2));
