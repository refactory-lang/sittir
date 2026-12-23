import type { BuilderNamespaceItem, ModuleImport, NamespaceMember, SignatureInput, TypeParameter, TypesItem } from './inputs/types.ts';
import type { TypeExpression } from './inputs/type-expression.ts';
import { kindRefType } from './kind-discriminant.ts';
import { objectType, qualifiersOf, referencedQualifiers, referencedTypeNames, wordsOf } from './type-expression.ts';
import { referencedValueNames } from './value-expression.ts';
import { ANY_BUILDERS_TYPE, LOOSE_PARAM } from './overlays/module.ts';
import type { ValueExpression } from './inputs/value-expression.ts';

type Declared = Exclude<TypesItem, ModuleImport> | NamespaceMember;

export interface References {
	readonly names: ReadonlySet<string>;
	readonly qualifiers: ReadonlySet<string>;
}

export function typeParameterTypes(typeParameters: readonly TypeParameter[] = []): TypeExpression[] {
	return typeParameters.flatMap((parameter) => [parameter.constraint, parameter.default].filter((type) => type !== undefined));
}

export function signatureTypes({ typeParameters, parameters, returnType }: SignatureInput): TypeExpression[] {
	return [...typeParameterTypes(typeParameters), ...parameters.map((parameter) => parameter.type), returnType];
}

export function itemTypes(item: TypesItem | NamespaceMember): readonly TypeExpression[] {
	switch (item.kind) {
		case 'typeAlias':
			return [item.type, ...typeParameterTypes(item.typeParameters)];
		case 'interface':
			return [objectType(item.members), ...typeParameterTypes(item.typeParameters), ...(item.extends ?? [])];
		case 'namespace':
			return item.members.flatMap(itemTypes);
		case 'kindNameReader':
			return item.cases.map((entry) => kindRefType(entry.ref));
		case 'function':
			return [...item.overloads, item.implementation].flatMap(signatureTypes);
		case 'builderNamespace':
			return item.decls.map((decl) => decl.type);
		case 'constant':
			return [item.type];
		default:
			return [];
	}
}

export function itemValues(item: TypesItem | NamespaceMember): readonly ValueExpression[] {
	switch (item.kind) {
		case 'builderNamespace':
			return [...item.decls.map((decl) => decl.value), item.returns];
		case 'constant':
			return [item.value];
		default:
			return [];
	}
}

export function readsLooseParam(item: BuilderNamespaceItem): boolean {
	return item.decls.some((decl) => referencedValueNames(decl.value).includes(LOOSE_PARAM));
}

export function referencesOf(items: readonly Declared[]): References {
	const members: string[] = [];
	const code: string[] = [];
	const names = new Set<string>();
	const visit = (item: Declared): void => {
		switch (item.kind) {
			case 'interface':
				members.push(...(item.verbatimMembers ?? []));
				return;
			case 'namespace':
				item.members.forEach(visit);
				return;
			case 'kindNameReader':
				names.add('TSKindId');
				return;
			case 'function':
				code.push(...item.body);
				return;
			case 'builderNamespace':
				names.add(item.interface);
				names.add(ANY_BUILDERS_TYPE);
				return;
			case 'text':
				code.push(item.text);
				return;
			case 'typeAlias':
			case 'constant':
			case 'enum':
			case 'lookupTable':
				return;
		}
	};
	items.forEach(visit);
	const types = items.flatMap(itemTypes);
	const values = items.flatMap(itemValues);
	const valueUses = [...values.flatMap(referencedValueNames), ...code.flatMap(wordsOf)];
	for (const name of [...types.flatMap(referencedTypeNames), ...members.flatMap(wordsOf), ...valueUses]) names.add(name);
	return { names, qualifiers: new Set([...types.flatMap(referencedQualifiers), ...members.flatMap(qualifiersOf), ...valueUses]) };
}

export function usedImports(candidates: readonly ModuleImport[], used: References): ModuleImport[] {
	const exported = new Set(candidates.flatMap((candidate) => (candidate.kind === 'exportTypes' ? candidate.names : [])));
	return candidates.flatMap((candidate): ModuleImport[] => {
		if (candidate.kind === 'exportStar' || candidate.kind === 'exportTypes' || candidate.kind === 'exportFrom' || (candidate.kind === 'import' && candidate.reexport === true)) return [candidate];
		if (candidate.kind === 'namespaceImport') return used.qualifiers.has(candidate.name) || exported.has(candidate.name) ? [candidate] : [];
		const [first, ...rest] = candidate.specifiers.filter((spec) => used.names.has(spec.local ?? spec.name) || exported.has(spec.local ?? spec.name));
		return first === undefined ? [] : [{ ...candidate, specifiers: [first, ...rest] as const }];
	});
}
