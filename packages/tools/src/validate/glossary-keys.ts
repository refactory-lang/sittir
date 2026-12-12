import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import ts from 'typescript6';

export const GLOSSARY_TREES: readonly string[] = [
	'packages/codegen/src/',
	'packages/common/src/',
	'packages/model/src/',
	'packages/tools/src/',
	'packages/types/src/'
];

export const GLOSSARY_DIR = 'docs/glossary';
export const UNDOCUMENTED_DEPTH = 2;
export const DEFAULT_CEILINGS = 'packages/tools/glossary-key-ceilings.json';

export const VALID_CLASSES = ['ok-bare-unique', 'ok-owner-qualified', 'ok-module'] as const;
export const BROKEN_CLASSES = [
	'ambiguous',
	'no-declaration',
	'wrong-owner',
	'dot-separated',
	'placeholder',
	'out-of-scope-file',
	'file-missing'
] as const;

export type ValidClass = (typeof VALID_CLASSES)[number];
export type BrokenClass = (typeof BROKEN_CLASSES)[number];
export type KeyClass = ValidClass | BrokenClass;
export type CountName = BrokenClass | 'undocumented';

export const COUNT_NAMES: readonly CountName[] = [...BROKEN_CLASSES, 'undocumented'];

export type DeclarationKind = 'declaration' | 'method' | 'field';

export interface Declaration {
	readonly path: readonly string[];
	readonly exported: boolean;
	readonly isStatic: boolean;
	readonly kind: DeclarationKind;
}

export interface GlossaryKey {
	readonly key: string;
	readonly where: string;
}

export interface ClassifiedKey extends GlossaryKey {
	readonly class: KeyClass;
	readonly resolved?: string;
}

type Modifiable = ts.Node;
type ExportTest = (node: ts.Node, name: string) => boolean;

function hasModifier(node: Modifiable, kind: ts.SyntaxKind): boolean {
	return ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((modifier) => modifier.kind === kind);
}

function nameOf(name: ts.Node | undefined): string | undefined {
	if (name === undefined) return undefined;
	if (
		ts.isIdentifier(name) ||
		ts.isStringLiteral(name) ||
		ts.isNumericLiteral(name) ||
		ts.isNoSubstitutionTemplateLiteral(name)
	) {
		return name.text;
	}
	if (
		ts.isComputedPropertyName(name) &&
		(ts.isStringLiteral(name.expression) || ts.isNoSubstitutionTemplateLiteral(name.expression))
	) {
		return name.expression.text;
	}
	return undefined;
}

function namesExportedByList(sourceFile: ts.SourceFile): ReadonlySet<string> {
	const names = new Set<string>();
	for (const statement of sourceFile.statements) {
		if (
			ts.isExportDeclaration(statement) &&
			statement.moduleSpecifier === undefined &&
			statement.exportClause !== undefined &&
			ts.isNamedExports(statement.exportClause)
		) {
			for (const element of statement.exportClause.elements) names.add((element.propertyName ?? element.name).text);
		}
		if (ts.isExportAssignment(statement) && ts.isIdentifier(statement.expression)) names.add(statement.expression.text);
	}
	return names;
}

function boundNames(name: ts.BindingName): readonly string[] {
	if (ts.isIdentifier(name)) return [name.text];
	return name.elements.flatMap((element) => (ts.isOmittedExpression(element) ? [] : boundNames(element.name)));
}

function unwrapExpression(expression: ts.Expression | undefined): ts.Expression | undefined {
	let current = expression;
	while (
		current !== undefined &&
		(ts.isParenthesizedExpression(current) ||
			ts.isSatisfiesExpression(current) ||
			(ts.isAsExpression(current) && ts.isConstTypeReference(current.type)))
	) {
		current = current.expression;
	}
	return current;
}

function isUndocumentedEligible(path: readonly string[], exported: boolean): boolean {
	return exported && path.length <= UNDOCUMENTED_DEPTH;
}

function isCounted(declaration: Declaration): boolean {
	return declaration.kind !== 'field' && isUndocumentedEligible(declaration.path, declaration.exported);
}

function isContextuallyDeclared(
	literal: ts.ObjectLiteralExpression,
	name: string,
	checker: ts.TypeChecker,
	counted: ReadonlySet<ts.Node>
): boolean {
	const contextual = checker.getContextualType(literal);
	const property = contextual === undefined ? undefined : checker.getPropertyOfType(contextual, name);
	return (property?.declarations ?? []).some(
		(declaration) =>
			counted.has(declaration) &&
			(declaration.getSourceFile() !== literal.getSourceFile() || declaration.end <= literal.pos || declaration.pos >= literal.end)
	);
}

interface FileDeclarations {
	readonly declarations: readonly Declaration[];
	readonly declaringNodes: ReadonlySet<ts.Node>;
}

export function enumerateDeclarations(
	sourceFile: ts.SourceFile,
	checker: ts.TypeChecker | undefined,
	counted: ReadonlySet<ts.Node>
): FileDeclarations {
	const listed = namesExportedByList(sourceFile);
	const found = new Map<string, Declaration>();
	const declaringNodes = new Set<ts.Node>();
	const add = (
		path: readonly string[],
		exported: boolean,
		kind: DeclarationKind,
		member: { readonly isStatic?: boolean; readonly node?: ts.Node } = {}
	): void => {
		const isStatic = member.isStatic ?? false;
		const id = `${path.join('::')}${isStatic ? '\u0000static' : ''}`;
		const prior = found.get(id);
		if (prior === undefined || (exported && !prior.exported)) found.set(id, { path, exported, isStatic, kind });
		if (member.node !== undefined && isUndocumentedEligible(path, exported)) declaringNodes.add(member.node);
	};

	const typeMembers = (type: ts.TypeNode | undefined, path: readonly string[], exported: boolean): void => {
		if (type === undefined) return;
		if (ts.isParenthesizedTypeNode(type)) typeMembers(type.type, path, exported);
		else if (ts.isUnionTypeNode(type) || ts.isIntersectionTypeNode(type))
			for (const member of type.types) typeMembers(member, path, exported);
		else if (ts.isConditionalTypeNode(type)) {
			typeMembers(type.trueType, path, exported);
			typeMembers(type.falseType, path, exported);
		} else if (ts.isTypeLiteralNode(type)) signatures(type.members, path, exported);
	};

	const signatures = (members: ts.NodeArray<ts.TypeElement>, path: readonly string[], exported: boolean): void => {
		for (const member of members) {
			if (
				!ts.isPropertySignature(member) &&
				!ts.isMethodSignature(member) &&
				!ts.isGetAccessorDeclaration(member) &&
				!ts.isSetAccessorDeclaration(member)
			)
				continue;
			const name = nameOf(member.name);
			if (name === undefined) continue;
			const own = [...path, name];
			add(own, exported, ts.isPropertySignature(member) ? 'field' : 'method', { node: member });
			if (ts.isPropertySignature(member)) typeMembers(member.type, own, exported);
		}
	};

	const classMembers = (node: ts.ClassLikeDeclaration, path: readonly string[], exported: boolean): void => {
		for (const member of node.members) {
			if (ts.isConstructorDeclaration(member)) {
				add([...path, 'constructor'], exported, 'method');
				for (const parameter of member.parameters) {
					const name = nameOf(parameter.name);
					const modifiers = ts.getModifiers(parameter) ?? [];
					if (name !== undefined && modifiers.length > 0 && !hasModifier(parameter, ts.SyntaxKind.PrivateKeyword)) {
						add([...path, name], exported, 'field', { node: parameter });
						typeMembers(parameter.type, [...path, name], exported);
					}
				}
				continue;
			}
			if (
				!ts.isMethodDeclaration(member) &&
				!ts.isGetAccessorDeclaration(member) &&
				!ts.isSetAccessorDeclaration(member) &&
				!ts.isPropertyDeclaration(member)
			)
				continue;
			const name = nameOf(member.name);
			if (name === undefined || hasModifier(member, ts.SyntaxKind.PrivateKeyword)) continue;
			const own = [...path, name];
			add(own, exported, ts.isPropertyDeclaration(member) ? 'field' : 'method', {
				isStatic: hasModifier(member, ts.SyntaxKind.StaticKeyword),
				node: member
			});
			if (ts.isPropertyDeclaration(member)) typeMembers(member.type, own, exported);
		}
	};

	const objectMembers = (
		expression: ts.Expression | undefined,
		path: readonly string[],
		exported: boolean,
		checker: ts.TypeChecker
	): void => {
		const literal = unwrapExpression(expression);
		if (literal === undefined || !ts.isObjectLiteralExpression(literal)) return;
		for (const property of literal.properties) {
			if (ts.isSpreadAssignment(property)) continue;
			const name = ts.isShorthandPropertyAssignment(property) ? property.name.text : nameOf(property.name);
			if (name === undefined) continue;
			const own = [...path, name];
			if (!isContextuallyDeclared(literal, name, checker, counted))
				add(own, exported, ts.isPropertyAssignment(property) || ts.isShorthandPropertyAssignment(property) ? 'field' : 'method');
			if (ts.isPropertyAssignment(property)) objectMembers(property.initializer, own, exported, checker);
		}
	};

	const namespaceMembers = (node: ts.ModuleDeclaration, prefix: readonly string[], exported: boolean): void => {
		if (!ts.isIdentifier(node.name)) return;
		const path = [...prefix, node.name.text];
		add(path, exported, 'declaration');
		if (node.body === undefined) return;
		if (ts.isModuleDeclaration(node.body)) namespaceMembers(node.body, path, exported);
		else if (ts.isModuleBlock(node.body))
			visit(node.body.statements, path, (member) => exported && hasModifier(member, ts.SyntaxKind.ExportKeyword));
	};

	const visit = (statements: ts.NodeArray<ts.Statement>, prefix: readonly string[], isExported: ExportTest): void => {
		for (const statement of statements) {
			if (ts.isFunctionDeclaration(statement) && statement.name !== undefined) {
				add([...prefix, statement.name.text], isExported(statement, statement.name.text), 'declaration');
			} else if (ts.isClassDeclaration(statement) && statement.name !== undefined) {
				const path = [...prefix, statement.name.text];
				const exported = isExported(statement, statement.name.text);
				add(path, exported, 'declaration');
				classMembers(statement, path, exported);
			} else if (ts.isInterfaceDeclaration(statement)) {
				const path = [...prefix, statement.name.text];
				const exported = isExported(statement, statement.name.text);
				add(path, exported, 'declaration');
				signatures(statement.members, path, exported);
			} else if (ts.isTypeAliasDeclaration(statement)) {
				const path = [...prefix, statement.name.text];
				const exported = isExported(statement, statement.name.text);
				add(path, exported, 'declaration');
				typeMembers(statement.type, path, exported);
			} else if (ts.isEnumDeclaration(statement)) {
				const path = [...prefix, statement.name.text];
				const exported = isExported(statement, statement.name.text);
				add(path, exported, 'declaration');
				for (const member of statement.members) {
					const name = nameOf(member.name);
					if (name !== undefined) add([...path, name], exported, 'field');
				}
			} else if (ts.isVariableStatement(statement)) {
				const constant = (statement.declarationList.flags & ts.NodeFlags.Const) !== 0;
				for (const declaration of statement.declarationList.declarations) {
					for (const bound of boundNames(declaration.name)) {
						const path = [...prefix, bound];
						const exported = isExported(statement, bound);
						add(path, exported, 'declaration');
						if (checker !== undefined && constant && ts.isIdentifier(declaration.name)) {
							objectMembers(declaration.initializer, path, exported, checker);
						}
					}
				}
			} else if (ts.isModuleDeclaration(statement) && ts.isIdentifier(statement.name)) {
				namespaceMembers(statement, prefix, isExported(statement, statement.name.text));
			}
		}
	};

	visit(sourceFile.statements, [], (node, name) => hasModifier(node, ts.SyntaxKind.ExportKeyword) || listed.has(name));
	return { declarations: [...found.values()], declaringNodes };
}

export function enumerateSource(file: string, source: string): readonly Declaration[] {
	const name = resolve(file);
	const host = ts.createCompilerHost(CHECKER_OPTIONS);
	const readSourceFile = host.getSourceFile;
	host.getSourceFile = (fileName, languageVersion, onError, shouldCreate) =>
		fileName === name
			? ts.createSourceFile(name, source, languageVersion, true)
			: readSourceFile(fileName, languageVersion, onError, shouldCreate);
	const program = ts.createProgram({ rootNames: [name], options: CHECKER_OPTIONS, host });
	const sourceFile = program.getSourceFile(name);
	if (sourceFile === undefined) throw new Error(`glossary-keys: no source for ${file}`);
	return enumerateProgram([{ file: name, sourceFile }], program.getTypeChecker()).get(name) ?? [];
}

interface SourceEntry {
	readonly file: string;
	readonly sourceFile: ts.SourceFile;
}

function enumerateProgram(entries: readonly SourceEntry[], checker: ts.TypeChecker): Map<string, readonly Declaration[]> {
	const counted = new Set<ts.Node>();
	for (const { sourceFile } of entries)
		for (const node of enumerateDeclarations(sourceFile, undefined, counted).declaringNodes) counted.add(node);
	const byFile = new Map<string, readonly Declaration[]>();
	for (const { file, sourceFile } of entries)
		byFile.set(file, enumerateDeclarations(sourceFile, checker, counted).declarations);
	return byFile;
}

function isTestFile(path: string): boolean {
	return path.split('/').includes('__tests__') || /\.(test|spec)(-d)?\.ts$/.test(path);
}

function isGeneratedSource(source: string): boolean {
	return source.startsWith('// Auto-generated');
}

function walkTs(root: string, directory: string, out: string[]): void {
	for (const entry of readdirSync(join(root, directory))) {
		const relativePath = `${directory}${entry}`;
		if (statSync(join(root, relativePath)).isDirectory()) {
			if (entry !== 'node_modules' && entry !== 'dist') walkTs(root, `${relativePath}/`, out);
		} else if (entry.endsWith('.ts') && !entry.endsWith('.d.ts') && !isTestFile(relativePath)) {
			out.push(relativePath);
		}
	}
}

export function inGlossaryTrees(file: string): boolean {
	return file.endsWith('.ts') && GLOSSARY_TREES.some((tree) => file.startsWith(tree));
}

const CHECKER_OPTIONS: ts.CompilerOptions = {
	noEmit: true,
	strict: true,
	allowImportingTsExtensions: true,
	module: ts.ModuleKind.ESNext,
	moduleResolution: ts.ModuleResolutionKind.Bundler,
	target: ts.ScriptTarget.ES2022,
	skipLibCheck: true,
	types: []
};

export function enumerateTrees(root: string): ReadonlyMap<string, readonly Declaration[]> {
	const files: string[] = [];
	for (const tree of GLOSSARY_TREES) if (existsSync(join(root, tree))) walkTs(root, tree, files);
	const sources = files.sort().filter((file) => !isGeneratedSource(readFileSync(join(root, file), 'utf8')));
	const program = ts.createProgram({ rootNames: sources.map((file) => join(root, file)), options: CHECKER_OPTIONS });
	const entries = sources.flatMap((file) => {
		const sourceFile = program.getSourceFile(join(root, file));
		return sourceFile === undefined ? [] : [{ file, sourceFile }];
	});
	return enumerateProgram(entries, program.getTypeChecker());
}

export function readKeys(root: string): readonly GlossaryKey[] {
	const directory = join(root, GLOSSARY_DIR);
	if (!existsSync(directory)) return [];
	const keys: GlossaryKey[] = [];
	for (const entry of readdirSync(directory).sort()) {
		if (!entry.endsWith('.md') || entry === 'README.md') continue;
		let fence: string | undefined;
		readFileSync(join(directory, entry), 'utf8')
			.split('\n')
			.forEach((line, index) => {
				if (fence !== undefined) {
					const closer = /^\s*(`{3,}|~{3,})\s*$/.exec(line)?.[1];
					if (closer !== undefined && closer[0] === fence[0] && closer.length >= fence.length) fence = undefined;
					return;
				}
				const opener = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
				if (opener !== undefined) {
					fence = opener;
					return;
				}
				const key = /^### `([^`]+)`/.exec(line)?.[1];
				if (key !== undefined && key.includes('::')) keys.push({ key, where: `${GLOSSARY_DIR}/${entry}:${index + 1}` });
			});
	}
	return keys;
}

function namesDeclaration(path: readonly string[], segments: readonly string[]): boolean {
	return segments.length === 1
		? path[path.length - 1] === segments[0]
		: path.length === segments.length && path.every((segment, index) => segment === segments[index]);
}

function declarationId(file: string, declaration: Declaration): string {
	return `${file}::${declaration.path.join('::')}${declaration.isStatic ? '\u0000static' : ''}`;
}

export interface Classification {
	readonly class: KeyClass;
	readonly resolved?: Declaration;
}

export function classifyKey(
	key: string,
	root: string,
	declarations: ReadonlyMap<string, readonly Declaration[]>
): Classification {
	const split = key.indexOf('::');
	const file = key.slice(0, split);
	const qualifier = key.slice(split + 2);
	if (!inGlossaryTrees(file)) return { class: 'out-of-scope-file' };
	if (!existsSync(join(root, file))) return { class: 'file-missing' };
	if (qualifier === 'module') return { class: 'ok-module' };
	const segments = qualifier.split('::');
	const name = segments[segments.length - 1]!;
	if (name === '<unknown>') return { class: 'placeholder' };
	if (qualifier.includes('.')) return { class: 'dot-separated' };
	const own = declarations.get(file) ?? [];
	const matches = own.filter((declaration) => namesDeclaration(declaration.path, segments));
	if (matches.length === 1)
		return { class: segments.length === 1 ? 'ok-bare-unique' : 'ok-owner-qualified', resolved: matches[0]! };
	if (matches.length > 1) return { class: 'ambiguous' };
	if (segments.length > 1 && own.some((declaration) => declaration.path[declaration.path.length - 1] === name))
		return { class: 'wrong-owner' };
	return { class: 'no-declaration' };
}

export interface Measurement {
	readonly counts: Readonly<Record<CountName, number>>;
	readonly valid: Readonly<Record<ValidClass, number>>;
	readonly keys: readonly ClassifiedKey[];
	readonly undocumented: readonly string[];
	readonly headings: number;
	readonly exported: number;
}

export function measure(root: string): Measurement {
	const declarations = enumerateTrees(root);
	const keys: ClassifiedKey[] = [];
	const resolved = new Set<string>();
	for (const { key, where } of readKeys(root)) {
		const result = classifyKey(key, root, declarations);
		keys.push({ key, where, class: result.class });
		if (result.resolved !== undefined) resolved.add(declarationId(key.slice(0, key.indexOf('::')), result.resolved));
	}
	const undocumented: string[] = [];
	let exported = 0;
	for (const [file, own] of declarations) {
		for (const declaration of own) {
			if (!isCounted(declaration)) continue;
			exported += 1;
			if (!resolved.has(declarationId(file, declaration)))
				undocumented.push(`${file}::${declaration.path.join('::')}${declaration.isStatic ? ' (static)' : ''}`);
		}
	}
	const tally = (names: readonly KeyClass[]): Record<string, number> =>
		Object.fromEntries(names.map((name) => [name, keys.filter((entry) => entry.class === name).length]));
	return {
		counts: { ...tally(BROKEN_CLASSES), undocumented: undocumented.length } as Record<CountName, number>,
		valid: tally(VALID_CLASSES) as Record<ValidClass, number>,
		keys,
		undocumented,
		headings: keys.length,
		exported
	};
}

export type Ceilings = Readonly<Partial<Record<CountName, number>>>;

export interface Regression {
	readonly name: CountName;
	readonly count: number;
	readonly ceiling: number | undefined;
}

export function compareWithCeilings(
	counts: Readonly<Record<CountName, number>>,
	ceilings: Ceilings
): readonly Regression[] {
	return COUNT_NAMES.flatMap((name) => {
		const ceiling = ceilings[name];
		return ceiling === undefined || counts[name] > ceiling ? [{ name, count: counts[name], ceiling }] : [];
	});
}

export function loweredCeilings(
	counts: Readonly<Record<CountName, number>>,
	ceilings: Ceilings
): Record<CountName, number> {
	return Object.fromEntries(
		COUNT_NAMES.map((name) => [
			name,
			ceilings[name] === undefined ? counts[name] : Math.min(ceilings[name]!, counts[name])
		])
	) as Record<CountName, number>;
}

export interface GlossaryKeysOptions {
	update?: boolean;
	table?: boolean;
	undocumented?: boolean;
	json?: boolean;
	ceilings?: string;
	root?: string;
}

export async function run(opts: GlossaryKeysOptions = {}): Promise<number> {
	const root = resolve(opts.root ?? process.cwd());
	const ceilingsPath = resolve(root, opts.ceilings ?? DEFAULT_CEILINGS);
	const measurement = measure(root);
	const existing: Ceilings = existsSync(ceilingsPath)
		? (JSON.parse(readFileSync(ceilingsPath, 'utf8')) as Ceilings)
		: {};
	const malformed = Object.entries(existing).filter(([, value]) => !Number.isInteger(value) || (value as number) < 0);
	if (malformed.length > 0) {
		console.error(
			`glossary-keys: ${relative(root, ceilingsPath)} holds a ceiling that is not a non-negative integer: ${malformed.map(([name]) => name).join(', ')}`
		);
		return 1;
	}

	if (opts.update) {
		const lowered = loweredCeilings(measurement.counts, existing);
		writeFileSync(ceilingsPath, `${JSON.stringify(lowered, null, '\t')}\n`, 'utf8');
		console.log(`glossary-keys: ceilings written to ${relative(root, ceilingsPath)}`);
	} else if (!existsSync(ceilingsPath)) {
		console.error(`glossary-keys: no ceilings at ${relative(root, ceilingsPath)} — run with --update to create them`);
		return 1;
	}

	const ceilings: Ceilings = opts.update ? loweredCeilings(measurement.counts, existing) : existing;
	const regressions = compareWithCeilings(measurement.counts, ceilings);

	if (opts.json) {
		console.log(
			JSON.stringify({ counts: measurement.counts, valid: measurement.valid, ceilings, regressions }, null, 1)
		);
	} else {
		console.log(`glossary-keys — ${measurement.headings} keys, ${measurement.exported} exported declarations to depth ${UNDOCUMENTED_DEPTH}`);
		for (const name of VALID_CLASSES) console.log(`${name}\t${measurement.valid[name]}`);
		console.log('class\tcount\tceiling');
		for (const name of COUNT_NAMES) console.log(`${name}\t${measurement.counts[name]}\t${ceilings[name] ?? '-'}`);
		if (opts.table) {
			console.log('');
			for (const entry of measurement.keys)
				if (!(VALID_CLASSES as readonly string[]).includes(entry.class))
					console.log(`${entry.class}\t${entry.key}\t${entry.where}`);
		}
		if (opts.undocumented) {
			console.log('');
			for (const id of measurement.undocumented) console.log(`undocumented\t${id}`);
		}
	}

	if (regressions.length > 0) {
		console.error('');
		for (const entry of regressions) {
			console.error(
				entry.ceiling === undefined
					? `RATCHET-REGRESSION: ${entry.name} has no ceiling (${entry.count}) — run with --update to create them`
					: `RATCHET-REGRESSION: ${entry.name} ${entry.count} > ceiling ${entry.ceiling} — a count may only fall; repair the keys or document the declarations, never raise the ceiling`
			);
		}
		return 1;
	}
	if (!opts.json) console.log('glossary-keys: ratchet OK (no count exceeds its ceiling)');
	return 0;
}
