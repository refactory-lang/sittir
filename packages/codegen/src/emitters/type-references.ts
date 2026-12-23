import type { ModuleImport, NamespaceMember, TypeParameter, TypesItem } from './inputs/types.ts';
import { kindRefType } from './kind-discriminant.ts';
import type { TypeExpression } from './inputs/type-expression.ts';
import { qualifiersOf, referencedQualifiers, referencedTypeNames, wordsOf } from './type-expression.ts';

type Declared = Exclude<TypesItem, ModuleImport> | NamespaceMember;

export interface References {
	readonly names: ReadonlySet<string>;
	readonly qualifiers: ReadonlySet<string>;
}

export const constraintsOf = (parameters: readonly TypeParameter[] | undefined): readonly TypeExpression[] => (parameters ?? []).flatMap(({ constraint }) => (constraint === undefined ? [] : [constraint]));

export function referencesOf(items: readonly Declared[]): References {
	const types: TypeExpression[] = [];
	const texts: string[] = [];
	const names = new Set<string>();
	const visit = (item: Declared): void => {
		switch (item.kind) {
			case 'typeAlias':
				types.push(item.type, ...constraintsOf(item.typeParameters));
				return;
			case 'interface':
				types.push(...constraintsOf(item.typeParameters), ...(item.extends ?? []), ...item.members.map((member): TypeExpression => ({ kind: 'objectType', members: [member] })));
				texts.push(...(item.verbatimMembers ?? []));
				return;
			case 'namespace':
				item.members.forEach(visit);
				return;
			case 'kindNameReader':
				names.add('TSKindId');
				types.push(...item.cases.map((entry) => kindRefType(entry.ref)));
				return;
			case 'enum':
			case 'lookupTable':
				return;
		}
	};
	items.forEach(visit);
	for (const name of [...types.flatMap(referencedTypeNames), ...texts.flatMap(wordsOf)]) names.add(name);
	return { names, qualifiers: new Set([...types.flatMap(referencedQualifiers), ...texts.flatMap(qualifiersOf)]) };
}

export function usedImports(candidates: readonly ModuleImport[], used: References): ModuleImport[] {
	return candidates.flatMap((candidate): ModuleImport[] => {
		if (candidate.kind === 'exportStar' || (candidate.kind === 'import' && candidate.reexport === true)) return [candidate];
		if (candidate.kind === 'namespaceImport') return used.qualifiers.has(candidate.name) ? [candidate] : [];
		const [first, ...rest] = candidate.specifiers.filter((spec) => used.names.has(spec.local ?? spec.name));
		return first === undefined ? [] : [{ ...candidate, specifiers: [first, ...rest] as const }];
	});
}
