import { asciiJson } from '../util/generated-source.ts';
import type { PropertySignature, TypeExpression } from './inputs/type-expression.ts';
import type { BuilderNamespaceItem, FunctionItem, ImportItem, ImportSpecifierInput, InterfaceItem, KindNameReaderItem, ModuleImport, TextBlockItem, LookupTableItem, NamespaceItem, NamespaceMember, SignatureInput, SignatureParameter, TypeAliasItem, TypeParameter, TypesItem } from './inputs/types.ts';
import { kindRefType } from './kind-discriminant.ts';
import { printPropertyName, printSignatures, printTypeExpression } from './type-expression.ts';
import { printValueExpression } from './value-expression.ts';
import { ANY_BUILDERS_TYPE, BUILDERS_ACCESS, BUILDERS_PARAM, BUILDERS_TYPE, LOOSE_PARAM } from './overlays/module.ts';
import { readsLooseParam } from './type-references.ts';

export type DeclaredItem = Exclude<TypesItem, ModuleImport | TextBlockItem>;

const commentOf = (item: DeclaredItem): string => (item.comment ?? []).map((line) => `// ${line}\n`).join('');

export function printTypeParameters(parameters: readonly TypeParameter[] | undefined): string {
	if (parameters === undefined || parameters.length === 0) return '';
	return `<${parameters.map(printTypeParameter).join(', ')}>`;
}

function printTypeParameter(parameter: TypeParameter): string {
	const constraint = parameter.constraint === undefined ? '' : ` extends ${printTypeExpression(parameter.constraint)}`;
	const fallback = parameter.default === undefined ? '' : ` = ${printTypeExpression(parameter.default)}`;
	return `${parameter.const === true ? 'const ' : ''}${parameter.name}${constraint}${fallback}`;
}

export const printParameter = (parameter: SignatureParameter): string => `${parameter.rest === true ? '...' : ''}${parameter.name}${parameter.optional === true ? '?' : ''}: ${printTypeExpression(parameter.type)}`;

export const printSignatureLine = (head: string, typeParameters: readonly TypeParameter[] | undefined, parameters: string, returnType: TypeExpression): string =>
	`${head}${printTypeParameters(typeParameters)}(${parameters}): ${printTypeExpression(returnType)}`;

const printSignature = (name: string, signature: SignatureInput, exported: boolean): string =>
	printSignatureLine(`${exported ? 'export ' : ''}function ${name}`, signature.typeParameters, signature.parameters.map(printParameter).join(', '), signature.returnType);

function printFunction(item: FunctionItem): string {
	const exported = item.exported !== false;
	return [...item.overloads.map((signature) => `${printSignature(item.name, signature, exported)};`), `${printSignature(item.name, item.implementation, exported)} {`, ...item.body, '}'].join('\n');
}

function printAlias(item: TypeAliasItem): string {
	const value = item.type.kind === 'objectType' && item.type.members.length > 0 ? `{\n${printMembers(item.type.members, 1)}}` : printTypeExpression(item.type);
	return `${item.exported ? 'export ' : ''}type ${item.name}${printTypeParameters(item.typeParameters)} = ${value};`;
}

function printMembers(members: readonly PropertySignature[], depth: number): string {
	const pad = '  '.repeat(depth);
	return members
		.map((member) => {
			if (member.type.kind !== 'objectType' || member.type.members.length === 0 || member.write !== undefined) return printSignatures(member).map((line) => `${pad}${line};\n`).join('');
			const head = `${pad}${member.readonly === true ? 'readonly ' : ''}${printPropertyName(member.name)}${member.optional === true ? '?' : ''}: `;
			return `${head}{\n${printMembers(member.type.members, depth + 1)}${pad}};\n`;
		})
		.join('');
}

function printInterface(item: InterfaceItem): string {
	const heritage = item.extends === undefined || item.extends.length === 0 ? '' : ` extends ${item.extends.map(printTypeExpression).join(', ')}`;
	const verbatim = (item.verbatimMembers ?? []).map((text) => `  ${text}\n`).join('');
	return `${item.exported ? 'export ' : ''}interface ${item.name}${printTypeParameters(item.typeParameters)}${heritage} ${item.members.length === 0 && verbatim === '' ? '{}' : `{\n${printMembers(item.members, 1)}${verbatim}}`}`;
}

const docOf = (item: { readonly doc?: string }): string => (item.doc === undefined ? '' : `/** ${item.doc} */\n`);

const indented = (text: string): string => text.replace(/^(?=.)/gm, '  ');

function printNamespace(item: NamespaceItem): string {
	return `${item.exported ? 'export ' : ''}namespace ${item.name} {\n${item.members.map((member) => `${indented(printNamespaceMember(member))}\n`).join('')}}`;
}

function printNamespaceMember(member: NamespaceMember): string {
	switch (member.kind) {
		case 'typeAlias':
			return `${docOf(member)}${printAlias(member)}`;
		case 'interface':
			return `${docOf(member)}${printInterface(member)}`;
		case 'namespace':
			return `${docOf(member)}${printNamespace(member)}`;
	}
}

function printLookupTable(item: LookupTableItem): string {
	return `${item.doc === undefined ? '' : `/** ${item.doc} */\n`}export const ${item.name}: ReadonlyMap<number, string> = new Map([\n${item.entries.map(([id, text]) => `  [${id}, ${asciiJson(text)}],\n`).join('')}]);`;
}

const UNKNOWN_KIND = 'default: throw new TypeError(`unknown kind name ${kindName}`);';

function printKindNameReader(item: KindNameReaderItem): string {
	const cases = item.cases.map((entry) => `    case ${asciiJson(entry.name)}: return ${printTypeExpression(kindRefType(entry.ref))};\n`).join('');
	return `export function ${item.name}(kindName: string): ${['TSKindId', ...item.nameless.map(String)].join(' | ')} {\n  switch (kindName) {\n${cases}    ${UNKNOWN_KIND}\n  }\n}`;
}

function printBuilderNamespace(item: BuilderNamespaceItem): string {
	const generic = `<${BUILDERS_TYPE} extends ${ANY_BUILDERS_TYPE}>`;
	const access = `\tconst ${BUILDERS_ACCESS} = <K extends keyof ${BUILDERS_TYPE}>(key: K): ${BUILDERS_TYPE}[K] => ${BUILDERS_PARAM}[key];`;
	const decls = item.decls.map((decl) => `\tconst ${decl.name}: ${printTypeExpression(decl.type)} = ${printValueExpression(decl.value)};`);
	const parameters = [`${BUILDERS_PARAM}: ${BUILDERS_TYPE}`, ...(readsLooseParam(item) ? [`${LOOSE_PARAM}: boolean`] : [])].join(', ');
	return [`export function ${item.name}${generic}(${parameters}): ${item.interface}<${BUILDERS_TYPE}> {`, access, ...decls, `\treturn ${printValueExpression(item.returns)};`, '}'].join('\n');
}

const printSpecifier = (spec: ImportSpecifierInput): string => `${spec.typeOnly === true ? 'type ' : ''}${spec.local === undefined ? spec.name : `${spec.name} as ${spec.local}`}`;

const printImport = (item: ImportItem): string => {
	const names = item.specifiers.map(printSpecifier).join(', ');
	const specifierList = `{ ${names} } from ${asciiJson(item.source)};`;
	return `import ${item.typeOnly ? 'type ' : ''}${specifierList}${item.reexport === true ? `\nexport ${specifierList}` : ''}`;
};

export function printItem(item: TypesItem): string {
	switch (item.kind) {
		case 'function':
			return `${commentOf(item)}${printFunction(item)}`;
		case 'import':
			return printImport(item);
		case 'namespaceImport':
			return `import ${item.typeOnly ? 'type ' : ''}* as ${item.name} from ${asciiJson(item.source)};`;
		case 'builderNamespace':
			return `${commentOf(item)}${printBuilderNamespace(item)}`;
		case 'text':
			return item.text;
		case 'exportFrom':
			return `export { ${item.specifiers.map(printSpecifier).join(', ')} } from ${asciiJson(item.source)};`;
		case 'constant':
			return `${commentOf(item)}${item.exported ? 'export ' : ''}const ${item.name}: ${printTypeExpression(item.type)} = ${printValueExpression(item.value)};`;
		case 'exportStar':
			return `export type * from ${asciiJson(item.source)};`;
		case 'exportTypes':
			return `export type { ${item.names.join(', ')} };`;
		case 'typeAlias':
			return `${commentOf(item)}${docOf(item)}${printAlias(item)}`;
		case 'interface':
			return `${commentOf(item)}${docOf(item)}${printInterface(item)}`;
		case 'enum':
			return `${commentOf(item)}export enum ${item.name} {\n${item.members.map((member) => `  ${member.name} = ${asciiJson(member.value)},\n`).join('')}}`;
		case 'lookupTable':
			return `${commentOf(item)}${printLookupTable(item)}`;
		case 'kindNameReader':
			return `${commentOf(item)}${printKindNameReader(item)}`;
		case 'namespace':
			return `${commentOf(item)}${docOf(item)}${printNamespace(item)}`;
	}
}

export class TypesLines {
	readonly #entries: DeclaredItem[] = [];
	#headings: string[] = [];

	heading(text: string): void {
		this.#headings.push(text);
	}

	item(item: DeclaredItem): void {
		const comment = [...this.#headings, ...(item.comment ?? [])];
		this.#entries.push(comment.length === 0 ? item : { ...item, comment });
		this.#headings = [];
	}

	items(): DeclaredItem[] {
		return [...this.#entries];
	}
}
