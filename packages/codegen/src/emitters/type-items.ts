import { asciiJson } from '../util/generated-source.ts';
import type { PropertySignature } from './inputs/type-expression.ts';
import type { InterfaceItem, KindNameReaderItem, LookupTableItem, NamespaceItem, NamespaceMember, TypeAliasItem, TypeParameter, TypesItem } from './inputs/types.ts';
import { kindRefType } from './kind-discriminant.ts';
import { printPropertyName, printTypeExpression } from './type-expression.ts';

export type DeclaredItem = Exclude<TypesItem, { readonly kind: 'verbatim' }>;

const commentOf = (item: DeclaredItem): string => (item.comment ?? []).map((line) => `// ${line}\n`).join('');

function printTypeParameters(parameters: readonly TypeParameter[] | undefined): string {
	if (parameters === undefined || parameters.length === 0) return '';
	return `<${parameters.map((parameter) => (parameter.constraint === undefined ? parameter.name : `${parameter.name} extends ${printTypeExpression(parameter.constraint)}`)).join(', ')}>`;
}

function printAlias(item: TypeAliasItem): string {
	const value = item.type.kind === 'objectType' && item.type.members.length > 0 ? `{\n${printMembers(item.type.members, 1)}}` : printTypeExpression(item.type);
	return `${item.exported ? 'export ' : ''}type ${item.name}${printTypeParameters(item.typeParameters)} = ${value};`;
}

function printMembers(members: readonly PropertySignature[], depth: number): string {
	const pad = '  '.repeat(depth);
	return members
		.map((member) => {
			const head = `${pad}${member.readonly === true ? 'readonly ' : ''}${printPropertyName(member.name)}${member.optional === true ? '?' : ''}: `;
			return member.type.kind === 'objectType' && member.type.members.length > 0 ? `${head}{\n${printMembers(member.type.members, depth + 1)}${pad}};\n` : `${head}${printTypeExpression(member.type)};\n`;
		})
		.join('');
}

function printInterface(item: InterfaceItem): string {
	const heritage = item.extends === undefined || item.extends.length === 0 ? '' : ` extends ${item.extends.map(printTypeExpression).join(', ')}`;
	const verbatim = (item.verbatimMembers ?? []).map((text) => `  ${text}\n`).join('');
	return `${item.exported ? 'export ' : ''}interface ${item.name}${heritage} ${item.members.length === 0 && verbatim === '' ? '{}' : `{\n${printMembers(item.members, 1)}${verbatim}}`}`;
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

export function printItem(item: TypesItem): string {
	switch (item.kind) {
		case 'verbatim':
			return item.text;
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
	readonly #entries: (string | DeclaredItem)[] = [];
	#headings: string[] = [];

	heading(text: string): void {
		this.#headings.push(text);
	}

	push(...lines: string[]): void {
		if (lines.every((line) => line === '')) {
			this.#entries.push(...lines);
			return;
		}
		this.#entries.push(...this.#headings.map((heading) => `// ${heading}`), ...lines);
		this.#headings = [];
	}

	item(item: DeclaredItem): void {
		const comment = [...this.#headings, ...(item.comment ?? [])];
		this.#entries.push(comment.length === 0 ? item : { ...item, comment });
		this.#headings = [];
	}

	text(): string {
		return this.#entries.map((entry) => (typeof entry === 'string' ? entry : printItem(entry))).join('\n');
	}

	items(): TypesItem[] {
		const items: TypesItem[] = [];
		let run: string[] = [];
		const flush = (): void => {
			if (run.length > 0) items.push({ kind: 'verbatim', text: run.join('\n') });
			run = [];
		};
		for (const entry of this.#entries) {
			if (typeof entry === 'string') {
				run.push(entry);
				continue;
			}
			flush();
			items.push(entry);
		}
		flush();
		return items;
	}
}
