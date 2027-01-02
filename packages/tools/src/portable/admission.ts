import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript6';
import { REPO_ROOT, grammarPackageDir, semmetreeDirOf } from '@semmetree/codegen/grammars';
import { PORTABLE_MAP_FILE, type GrammarName } from '@semmetree/model/grammars';
import { VOCABULARY_DIR, portableGrammars, readVocabulary } from '@semmetree/codegen/bindings';
import { generate, grammarMapName, rawGroupOf, type ExactSet, type PortableMapOutput } from '@semmetree/codegen';

export interface AdmissionSlot {
	readonly grammar: string;
	readonly path: string;
	readonly slot: string;
	readonly excess: readonly string[];
}

export interface AdmissionRaw {
	readonly grammar: string;
	readonly kind: number;
	readonly value: number;
	readonly perSlot: { readonly kind: number; readonly value: number };
}

export interface AdmissionUnformed {
	readonly grammar: string;
	readonly path: string;
	readonly slot: string;
}

export interface AdmissionReport {
	readonly untyped: readonly string[];
	readonly slots: readonly AdmissionSlot[];
	readonly raw: readonly AdmissionRaw[];
	readonly unformed: readonly AdmissionUnformed[];
}

export const excessOf = (admitted: ReadonlySet<string>, exact: Pick<ExactSet, 'kinds'>): readonly string[] => {
	const held = new Set(exact.kinds);
	return [...admitted].filter((kind) => !held.has(kind)).sort();
};

const COMPILER_OPTIONS: ts.CompilerOptions = {
	strict: true,
	noEmit: true,
	allowImportingTsExtensions: true,
	target: ts.ScriptTarget.ESNext,
	module: ts.ModuleKind.ESNext,
	moduleResolution: ts.ModuleResolutionKind.Bundler,
	skipLibCheck: true
};

export const generatedMap = async (grammar: string): Promise<PortableMapOutput | undefined> =>
	(await generate({ grammar, outputDir: join(grammarPackageDir(grammar as GrammarName), 'src') })).portableMap;

function typeAliases(grammar: string, mapSource: string, aliases: readonly string[]): ReadonlyMap<number, Set<string>> {
	const dir = grammarPackageDir(grammar as GrammarName);
	const map = grammarMapName(grammar);
	const mapFile = join(dir, 'src', PORTABLE_MAP_FILE);
	const census = join(semmetreeDirOf({ dir }), '__slots.ts');
	const text = `import type * as V from '../../types/src/vocabulary/index.ts';\nimport type { ${map} } from '../src/${PORTABLE_MAP_FILE}';\n${aliases.map((alias, i) => `export type A${i} = ${alias};`).join('\n')}\n`;
	const host = ts.createCompilerHost(COMPILER_OPTIONS);
	const getSourceFile = host.getSourceFile.bind(host);
	const fileExists = host.fileExists.bind(host);
	const written = new Map([
		[census, text],
		[mapFile, mapSource]
	]);
	host.getSourceFile = (at, version) => (written.has(at) ? ts.createSourceFile(at, written.get(at)!, version) : getSourceFile(at, version));
	host.fileExists = (at) => written.has(at) || fileExists(at);
	const program = ts.createProgram([census], COMPILER_OPTIONS, host);
	const checker = program.getTypeChecker();
	const out = new Map<number, Set<string>>();
	for (const alias of program.getSourceFile(census)!.statements.filter(ts.isTypeAliasDeclaration))
		out.set(Number(alias.name.text.slice(1)), kindsOf(checker, checker.getTypeAtLocation(alias.name), new Set()));
	return out;
}

const vocabularyFiles = (dir: string): string[] =>
	readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return vocabularyFiles(path);
		return path.endsWith('.ts') && entry.name !== 'augment.ts' ? [path] : [];
	});

function untypedSlots(): string[] {
	const out: string[] = [];
	for (const file of vocabularyFiles(VOCABULARY_DIR)) {
		const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.ESNext, true);
		const visit = (node: ts.Node): void => {
			if (ts.isTypeReferenceNode(node) && node.typeName.getText() === 'Slot' && node.typeArguments?.length === 4) {
				const [, path, slot, fallback] = node.typeArguments;
				const arms = ts.isUnionTypeNode(fallback!) ? fallback.types : [fallback!];
				if (arms.some((arm) => arm.kind === ts.SyntaxKind.UnknownKeyword)) out.push(`${relative(REPO_ROOT, file)}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${path!.getText().slice(1, -1)}.${slot!.getText().slice(1, -1)}`);
			}
			ts.forEachChild(node, visit);
		};
		visit(source);
	}
	return [...new Set(out)].sort();
}

function kindsOf(checker: ts.TypeChecker, type: ts.Type, out: Set<string>): Set<string> {
	if (type.isUnion()) for (const t of type.types) kindsOf(checker, t, out);
	else if (checker.isArrayType(type) || checker.isTupleType(type))
		for (const t of checker.getTypeArguments(type as ts.TypeReference)) kindsOf(checker, t, out);
	else {
		const kind = type.getProperty('$path');
		if (kind !== undefined) {
			const value = checker.getNonNullableType(checker.getTypeOfSymbol(kind));
			for (const t of value.isUnion() ? value.types : [value]) if (t.isStringLiteral()) out.add(t.value);
		}
	}
	return out;
}

export async function portableAdmission(given?: readonly string[]): Promise<AdmissionReport> {
	const grammars = given ?? (await portableGrammars());
	const slots: AdmissionSlot[] = [];
	const raw: AdmissionRaw[] = [];
	const unformed: AdmissionUnformed[] = [];
	const { kinds: vocabulary } = await readVocabulary(VOCABULARY_DIR);
	for (const grammar of grammars) {
		const generated = await generatedMap(grammar);
		if (generated === undefined) continue;
		const map = grammarMapName(grammar);
		const viewed = new Set(generated.reads.viewed);
		const pairs = [...generated.exact].flatMap(([path, at]) => (viewed.has(path) ? [...at].map(([slot, set]) => ({ path, slot, set })) : []));
		const admittedBy = typeAliases(grammar, generated.source, pairs.map(({ path, slot }) => `V.${vocabulary.get(path)!.name}<${map}>['${slot}']`));
		pairs.forEach(({ path, slot, set }, i) => {
			const excess = excessOf(admittedBy.get(i) ?? new Set(), set);
			if (excess.length > 0) slots.push({ grammar, path, slot, excess });
		});
		const perSlot = { kind: 0, value: 0 };
		const kinds = { kind: new Set<string>(), value: new Set<string>() };
		for (const [, at] of generated.exact)
			for (const [, set] of at)
				for (const arm of set.raw) {
					const group = rawGroupOf(arm.reasons);
					perSlot[group]++;
					kinds[group].add(arm.kind);
				}
		raw.push({ grammar, kind: kinds.kind.size, value: kinds.value.size, perSlot });
		for (const test of generated.unformed) unformed.push({ grammar, ...test });
	}
	return { untyped: untypedSlots(), slots, raw, unformed };
}

export function formatAdmission(report: AdmissionReport): string {
	const lines = [`${report.untyped.length} slot defaults admit unknown`];
	for (const site of report.untyped) lines.push(`  ${site}`);
	for (const grammar of new Set(report.raw.map((r) => r.grammar))) {
		const over = report.slots.filter((m) => m.grammar === grammar);
		const raw = report.raw.find((r) => r.grammar === grammar)!;
		const unformed = report.unformed.filter((u) => u.grammar === grammar);
		lines.push(
			`${grammar}: ${over.length} slots admit a kind outside their exact set; raw-node arms by claimed kind ${raw.kind} per kind, ${raw.value} per value (by slot ${raw.perSlot.kind}, ${raw.perSlot.value}); ${unformed.length} build kind tests at a slot with no exact set`
		);
		for (const m of over) lines.push(`  ${m.path}.${m.slot}: ${m.excess.join(' ')}`);
		const sites = new Map<string, number>();
		for (const u of unformed) sites.set(`${u.path}.${u.slot}`, (sites.get(`${u.path}.${u.slot}`) ?? 0) + 1);
		for (const [site, count] of sites) lines.push(`  unformed ${site}: ${count}`);
	}
	return lines.join('\n');
}

export interface PortableAdmissionOptions {
	readonly grammars?: readonly string[];
}

export async function run(options: PortableAdmissionOptions = {}): Promise<number> {
	process.stdout.write(`${formatAdmission(await portableAdmission(options.grammars))}\n`);
	return 0;
}
