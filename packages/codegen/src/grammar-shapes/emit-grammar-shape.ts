import { asciiJson, assertAsciiSource } from '../util/generated-source.ts';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format as oxfmtFormat } from 'oxfmt';
import { OXFMT_EFFECTIVE_CONFIG } from '../oxfmt-config.ts';
import { grammarPackages, packageRequire, sittirDirOf, type GrammarPackage } from '../grammars.ts';
import { BASE_ENTRY } from '@sittir/model/grammars';
import { emitGenerated } from '../emit-generated.ts';
import type { GrammarShapeEmitInput } from '../emitters/inputs/grammar-shape.ts';

const SHAPES_DIR = dirname(fileURLToPath(import.meta.url));
const BASE_IMPORT = /^import raw from '([^']+)';$/m;

export const ENRICHED_SHAPE_FILE = 'enriched-shape.ts';

const capitalized = (name: string): string => `${name.charAt(0).toUpperCase()}${name.slice(1)}`;

export function grammarShapeFile(name: string): string {
	return join(SHAPES_DIR, `grammar-shape.${name}.ts`);
}

const ENRICH_MODULE = join(SHAPES_DIR, '..', 'dsl', 'enrich.ts');
const UPSTREAM_PREFIX = 'tree-sitter-';
const UPSTREAM_TYPES_DIR = join(SHAPES_DIR, 'upstream');

function upstreamSpecifier(pkg: GrammarPackage): string {
	const basePath = join(pkg.dir, BASE_ENTRY);
	const specifier = BASE_IMPORT.exec(readFileSync(basePath, 'utf8'))?.[1];
	if (specifier === undefined) throw new Error(`${basePath}: no \`import raw from '<upstream grammar.js>';\` line`);
	if (!specifier.startsWith(UPSTREAM_PREFIX) || !specifier.endsWith('.js')) {
		throw new Error(`${basePath}: '${specifier}' must be a '${UPSTREAM_PREFIX}<name>/…/grammar.js' package specifier`);
	}
	return specifier;
}

export function upstreamDeclarationFile(pkg: GrammarPackage): string {
	return join(UPSTREAM_TYPES_DIR, `${upstreamSpecifier(pkg).slice(UPSTREAM_PREFIX.length).replace(/\.js$/, '')}.d.ts`);
}

export function enrichedShapeFile(pkg: Pick<GrammarPackage, 'dir'>): string {
	return join(sittirDirOf(pkg), ENRICHED_SHAPE_FILE);
}

export function emitUpstreamDeclarationSource(pkg: GrammarPackage): string {
	const from = (file: string): string => relative(dirname(upstreamDeclarationFile(pkg)), file);
	const typeName = `${capitalized(pkg.name)}GrammarShape`;
	const enrichedName = `${capitalized(pkg.name)}EnrichedShape`;
	return [
		`import type { WithEnrichedShape } from '${from(ENRICH_MODULE)}';`,
		`import type { ${typeName} } from '${from(grammarShapeFile(pkg.name))}';`,
		`import type { ${enrichedName} } from '${from(enrichedShapeFile(pkg))}';`,
		'',
		`declare const base: ${typeName} & WithEnrichedShape<${enrichedName}>;`,
		'export default base;',
		''
	].join('\n');
}

export function upstreamGrammarJson(pkg: GrammarPackage): string {
	const specifier = upstreamSpecifier(pkg);
	const grammarJs = specifier.startsWith('.') ? resolve(pkg.dir, specifier) : packageRequire(pkg).resolve(specifier);
	return realpathSync(join(dirname(grammarJs), 'src', 'grammar.json'));
}

export function grammarShapeEmitInput(name: string, upstream: { readonly name: string; readonly rules: GrammarShapeEmitInput['shape']['rules']; readonly supertypes?: readonly string[] }): GrammarShapeEmitInput {
	const constName = `${name}GrammarShape`;
	return { constName, typeName: capitalized(constName), shape: { name: upstream.name, rules: upstream.rules, supertypes: upstream.supertypes ?? [] } };
}

export async function emitGrammarShapeSource(pkg: GrammarPackage): Promise<string> {
	const upstream = JSON.parse(readFileSync(upstreamGrammarJson(pkg), 'utf8')) as Parameters<typeof grammarShapeEmitInput>[1];
	const { text } = await emitGenerated(pkg.name, { module: 'grammar-shape.ts', input: grammarShapeEmitInput(pkg.name, upstream) });
	return formattedSource(grammarShapeFile(pkg.name), text);
}

export function emitEnrichedShapeSource(pkg: GrammarPackage, rules: Readonly<Record<string, unknown>>): Promise<string> {
	const constName = `${pkg.name}EnrichedShape`;
	const source = `export const ${constName} = ${asciiJson({ name: pkg.name, rules }, 1)} as const;\n\nexport type ${capitalized(constName)} = typeof ${constName};\n`;
	return formattedSource(enrichedShapeFile(pkg), source);
}

async function formattedSource(path: string, source: string): Promise<string> {
	const formatted = await oxfmtFormat(path, source, OXFMT_EFFECTIVE_CONFIG);
	if (formatted.errors.length > 0) throw new Error(`oxfmt failed to format ${path}`);
	assertAsciiSource(path, formatted.code);
	return formatted.code;
}

export function shapePackages(names: readonly string[]): readonly GrammarPackage[] {
	return grammarPackages().filter((pkg) => existsSync(join(pkg.dir, BASE_ENTRY)) && (names.length === 0 || names.includes(pkg.name)));
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	for (const pkg of shapePackages(process.argv.slice(2))) {
		const source = await emitGrammarShapeSource(pkg);
		writeFileSync(grammarShapeFile(pkg.name), source);
		mkdirSync(dirname(upstreamDeclarationFile(pkg)), { recursive: true });
		writeFileSync(upstreamDeclarationFile(pkg), emitUpstreamDeclarationSource(pkg));
		console.log(`wrote grammar-shape.${pkg.name}.ts (${source.length} bytes)`);
	}
}
